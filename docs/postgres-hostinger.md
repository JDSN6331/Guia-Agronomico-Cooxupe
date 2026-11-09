# Postgres para VPS Hostinger + Easypanel

## O que foi estruturado

Esta base prepara a aplicacao para sair do modelo dependente de Supabase e operar com Postgres proprio, mantendo o mesmo fluxo de negocio:

- administrador cria o usuario;
- usuario recebe convite;
- usuario define a senha no primeiro acesso;
- papeis `admin` e `tecnico`;
- recuperacao de senha;
- sessoes persistidas;
- trilha de auditoria.

Arquivos principais:

- `docker-compose.yml`: Postgres local para desenvolvimento e testes.
- `database/init/001_postgres_base.sql`: schema principal.
- `database/init/002_dev_seed.sql`: usuario administrador local.
- `.env.example`: variaveis de ambiente de referencia.

## Modelo de dados

### `app_users`

Substitui a dupla `auth.users` + `profiles` do Supabase. Centraliza:

- identificacao do usuario;
- perfil basico (`nome_completo`, `cargo`);
- status da conta;
- hash da senha;
- datas de verificacao e ultimo acesso.

### `user_roles`

Mantem o mesmo conceito atual de papeis da aplicacao. Hoje os valores sao:

- `admin`
- `tecnico`

### `user_invites`

Registra os convites criados por administradores para o primeiro acesso.

### `password_reset_tokens`

Armazena tokens de redefinicao de senha com expiracao e uso unico.

### `user_sessions`

Permite controlar sessoes da aplicacao sem depender do Supabase Auth.

### `audit_log`

Guarda eventos administrativos e operacionais importantes.

## Banco local para testes

1. Copie `.env.example` para `.env.local` ou ajuste seu `.env` com as variaveis de Postgres.
2. Suba o banco:

```sh
npm run db:up
```

3. O banco sera iniciado com:

- database: `guia_agronomico`
- usuario: `postgres`
- senha: `postgres`
- porta: `5432`

4. Usuario inicial de desenvolvimento:

- e-mail: `admin@local.test`
- senha: `Alterar123!`

Troque essa senha assim que começar a usar o ambiente.

Para acompanhar logs:

```sh
npm run db:logs
```

Para desligar:

```sh
npm run db:down
```

Se alterar os scripts SQL depois do primeiro start, aplique uma migração no banco existente. Não remova volumes de bancos que contenham usuários ou históricos a preservar.

## Estrutura recomendada no Easypanel

Na VPS Hostinger, a recomendacao e:

1. Criar um servico `Postgres 16`.
2. Associar volume persistente dedicado.
3. Restringir acesso externo ao minimo necessario.
4. Conectar a aplicacao via rede interna do Easypanel.
5. Configurar backups automaticos.
6. Publicar apenas a aplicacao, nao o banco diretamente na internet.

Variaveis esperadas em producao:

```env
DATABASE_URL=postgresql://usuario:senha@host-interno:5432/guia_agronomico
POSTGRES_DB=guia_agronomico
POSTGRES_USER=usuario
POSTGRES_PASSWORD=senha-forte
POSTGRES_PORT=5432
```

## Estado atual da integração

O código atual usa PostgreSQL no servidor para autenticação, administração e
monitoramento; no desenvolvimento local sem DATABASE_URL, usa SQLite.
As variáveis SUPABASE_* não substituem DATABASE_URL nessa implementação.

DATABASE_URL deve apontar para o banco onde já existem public.app_users e
public.user_sessions. O nome de exemplo guia_agronomico não deve substituir o
nome de um banco existente que já contenha os usuários da instalação.
A aplicação não executa o schema base nem o seed em produção.

Para erros de monitoramento, consulte [Monitoramento de acessos](monitoramento-acessos.md)
e execute o diagnóstico somente de leitura em database/diagnostico-monitoramento.sql
na conexão da aplicação antes de alterar qualquer estrutura.
