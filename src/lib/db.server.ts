import path from "node:path";
import fs from "node:fs";
import { scryptSync } from "node:crypto";
import postgres from "postgres";

// Determinar se estamos em modo produção (PostgreSQL) ou modo local de desenvolvimento (SQLite)
const env = process.env;
const isProd =
  env["NODE_ENV"] === "production" ||
  Boolean(env["DATABASE_URL"] && env["DATABASE_URL"].startsWith("postgres"));

let postgresClient: any = null;
let sqliteDb: any = null;
let databaseReady: Promise<unknown> | undefined = Promise.resolve();
let monitoringRetryAt = 0;

if (isProd) {
  const DATABASE_URL = env["DATABASE_URL"];
  if (!DATABASE_URL || !/^postgres(?:ql)?:\/\//.test(DATABASE_URL)) {
    throw new Error(
      "Configure DATABASE_URL com a conexão PostgreSQL do banco existente da aplicação.",
    );
  }
  postgresClient = postgres(DATABASE_URL, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });

  // Não aplica schema base nem seeds: a conexão deve apontar para os dados existentes.
  databaseReady = undefined;
  void ensureMonitoringReady().catch(() => {
    // O erro já foi registrado; uma próxima consulta poderá tentar novamente.
  });
} else {
  // Inicialização do SQLite para desenvolvimento local (import dinâmico para não carregar nativos em produção)
  const { default: Database } = await import("better-sqlite3");
  const dbDir = path.resolve(process.cwd(), "database");
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const dbPath = path.join(dbDir, "dev.sqlite");
  sqliteDb = new Database(dbPath);
  sqliteDb.pragma("journal_mode = WAL");

  // Criar estrutura de tabelas SQLite no ambiente de desenvolvimento
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS app_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      nome_completo TEXT,
      cargo TEXT,
      password_hash TEXT,
      status TEXT NOT NULL DEFAULT 'invited',
      email_verified_at TEXT,
      last_sign_in_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, role),
      FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_invites (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      accepted_at TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      session_token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS user_session_activity (
      session_id TEXT PRIMARY KEY REFERENCES user_sessions(id) ON DELETE CASCADE,
      last_seen_at TEXT NOT NULL,
      active_seconds INTEGER NOT NULL DEFAULT 0 CHECK (active_seconds >= 0),
      tracked_from TEXT NOT NULL
    );
  `);

  // Restauração / Seed do administrador principal no SQLite local
  const adminId = "00000000-0000-0000-0000-000000000001";
  const salt = "1234567890abcdef";
  const key = scryptSync("123456", salt, 64).toString("hex");
  const adminHash = `${salt}:${key}`;

  sqliteDb
    .prepare(
      `
    INSERT INTO app_users (id, email, nome_completo, cargo, password_hash, status, email_verified_at)
    VALUES (?, ?, ?, ?, ?, 'active', CURRENT_TIMESTAMP)
    ON CONFLICT(email) DO UPDATE SET
      nome_completo = 'José Duque da Silva Neto',
      cargo = 'Administrador do Sistema',
      password_hash = excluded.password_hash,
      status = 'active'
  `,
    )
    .run(
      adminId,
      "joseduque@cooxupe.com.br",
      "José Duque da Silva Neto",
      "Administrador do Sistema",
      adminHash,
    );

  sqliteDb
    .prepare(
      `
    INSERT INTO user_roles (id, user_id, role)
    VALUES (?, ?, 'admin')
    ON CONFLICT(user_id, role) DO NOTHING
  `,
    )
    .run("00000000-0000-0000-0000-000000000002", adminId);
}

// Apenas o monitoramento depende desta migração; autenticação usa o schema existente.
async function prepararMonitoramento(): Promise<void> {
  const [schema] = await postgresClient`
    SELECT to_regclass('public.app_users')::text AS users_table,
      to_regclass('public.user_sessions')::text AS sessions_table,
      to_regclass('public.user_session_activity')::text AS activity_table
  `;
  if (!schema?.users_table || !schema?.sessions_table) {
    const ausentes = [
      !schema?.users_table && "public.app_users",
      !schema?.sessions_table && "public.user_sessions",
    ].filter(Boolean);
    throw new Error(
      "MONITORING_BASE_MISSING: tabelas ausentes: " +
        ausentes.join(", ") +
        ". Confira DATABASE_URL e o banco/schema dos usuários existentes. Não recrie o banco nem aplique o seed de desenvolvimento.",
    );
  }
  if (!schema.activity_table) {
    const migration = fs.readFileSync(
      path.join(process.cwd(), "database", "migrations", "003_session_activity.sql"),
      "utf-8",
    );
    await postgresClient.begin(async (transaction: postgres.TransactionSql) => {
      await transaction.unsafe(migration);
    });
  }
  // Uma tabela já provisionada só exige leitura, sem tentar executar DDL novamente.
  await postgresClient`
    SELECT session_id, last_seen_at, active_seconds, tracked_from
    FROM public.user_session_activity LIMIT 0
  `;
}

export async function ensureMonitoringReady(): Promise<void> {
  if (!isProd) return;
  if (!databaseReady || (monitoringRetryAt > 0 && Date.now() >= monitoringRetryAt)) {
    monitoringRetryAt = 0;
    databaseReady = prepararMonitoramento().catch((error: unknown) => {
      monitoringRetryAt = Date.now() + 30_000;
      const cause = error as { code?: string; message?: string };
      console.error("[Database monitoring]", cause.code || "INITIALIZATION_FAILED", cause.message);
      throw error;
    });
  }
  await databaseReady;
}

/** Consulta unificada para SQLite (desenvolvimento) e PostgreSQL (produção). */
export async function sql(strings: TemplateStringsArray, ...values: any[]): Promise<any[]> {
  if (isProd && postgresClient) {
    return (postgresClient as any)(strings, ...values);
  }

  // Processamento local SQLite
  let queryStr = "";
  const params: any[] = [];

  for (let i = 0; i < strings.length; i++) {
    queryStr += strings[i];
    if (i < values.length) {
      const val = values[i];
      queryStr += "?";
      if (val instanceof Date) {
        params.push(val.toISOString());
      } else {
        params.push(val === undefined ? null : val);
      }
    }
  }

  // Limpar qualificadores e casting de tipos específicos do Postgres (como public., ::uuid, ::text, ::user_status, etc.)
  queryStr = queryStr
    .replace(/public\./g, "")
    .replace(/::[a-zA-Z0-9_.]+/gi, "")
    .replace(/now\(\)/gi, "CURRENT_TIMESTAMP");

  const trimmed = queryStr.trim();
  const isSelect = /^SELECT/i.test(trimmed);

  try {
    const stmt = sqliteDb.prepare(queryStr);
    if (isSelect) {
      return stmt.all(...params);
    } else {
      const info = stmt.run(...params);
      return [{ count: String(info.changes), id: String(info.lastInsertRowid) }];
    }
  } catch (err: any) {
    console.error("[SQLite Query Error]:", err.message, "Query:", queryStr, "Params:", params);
    throw err;
  }
}
