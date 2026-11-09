import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { createHash } from "node:crypto";
import XLSX from "xlsx";

const encode = (source) => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const oficial = json("../src/data/programa2026.json");
const familias = json("../src/data/familias-complementares.json");
function moduleUrl(name, imports = {}) {
  let source = stripTypeScriptTypes(
    readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8"),
  );
  for (const [name, url] of Object.entries(imports))
    source = source.replaceAll(JSON.stringify(name), JSON.stringify(url));
  return encode(source);
}
const parserUrl = moduleUrl("programa-import", { xlsx: import.meta.resolve("xlsx") });
const schemaUrl = moduleUrl("programa-schema", { zod: import.meta.resolve("zod") });
const { importarProgramaExcel, formatarDosagem } = await import(parserUrl);
const { programaSchema } = await import(schemaUrl);
const { lerArquivoPrograma } = await import(
  moduleUrl("programa-file", {
    xlsx: import.meta.resolve("xlsx"),
    "./programa-import": parserUrl,
    "./programa-schema": schemaUrl,
    "@/data/familias-complementares.json": encode(`export default ${JSON.stringify(familias)}`),
  })
);
const bytes = readFileSync(new URL("../Programa de Uso Geral.xlsx", import.meta.url));
const workbook = () => XLSX.read(bytes, { type: "buffer" });
const programa = importarProgramaExcel(workbook(), familias);
const trim = (value) => String(value ?? "").trim();

test("base incorporada corresponde à planilha atual, com todas as tabelas", () => {
  assert.equal(oficial.hashFonte, createHash("sha256").update(bytes).digest("hex"));
  for (const key of ["cafe", "milhoSoja", "nutrientes", "calendarioAdulto", "calendarioFormacao"])
    assert.deepEqual(oficial[key], programa[key]);
  assert.deepEqual(
    [
      programa.cafe.length,
      programa.milhoSoja.length,
      programa.nutrientes.length,
      programa.calendarioAdulto.length,
      programa.calendarioFormacao.length,
    ],
    [473, 522, 5, 8, 3],
  );
  assert.equal(programaSchema.safeParse(oficial).success, true);
});

test("todos os campos dos catálogos conferem com as células da fonte", () => {
  const w = workbook();
  for (const [name, key, fields] of [
    [
      "Café",
      "cafe",
      {
        produto: 0,
        ingrediente: 1,
        fornecedor: 2,
        unidadeFormacao: 7,
        unidadeProducao: 10,
        instrucoes: 11,
        funcao: 12,
        carencia: 13,
      },
    ],
    [
      "Milho e Soja",
      "milhoSoja",
      {
        produto: 0,
        fornecedor: 1,
        grupo: 2,
        cultura: 3,
        dosagem: 4,
        instrucoes: 5,
        funcao: 6,
        composicao: 7,
        carencia: 8,
      },
    ],
  ]) {
    const rows = XLSX.utils
      .sheet_to_json(w.Sheets[name], { header: 1, raw: false, defval: "" })
      .slice(1);
    assert.equal(rows.filter((r) => r.some(Boolean)).length, programa[key].length);
    rows.forEach((row, i) => {
      for (const [field, col] of Object.entries(fields))
        assert.equal(programa[key][i][field], trim(row[col]), `${name} linha ${i + 2}, ${field}`);
      if (name === "Café" && trim(row[3])) assert.equal(programa[key][i].familia, trim(row[3]));
    });
  }
});

test("dosagens numéricas, faixas, textos, vazios e células mescladas mantêm seu significado", () => {
  for (const [dose, unit, expected] of [
    ["1 a 2", "L/ha", "1 a 2 L/ha"],
    ["50-100", "ml/100 l água", "50-100 ml/100 l água"],
    ["0,08 ml/planta", "L/ha", "0,08 ml/planta"],
    ["NA", "L/ha", "NA"],
    ["", "L/ha", ""],
    ["2", "", "2"],
  ])
    assert.equal(formatarDosagem(dose, unit), expected);
  assert.equal(
    programa.cafe.find((p) => p.produto === "Biopleno Folha").dosagens["Em Produção"],
    "1 a 2 L/ha",
  );
  assert.equal(
    programa.cafe.find((p) => p.produto === "Pratico").dosagens.Plantio,
    "0,08 ml/planta",
  );
  const w = workbook();
  const sheet = w.Sheets["Café"];
  const merged = sheet["!merges"][0];
  const row = merged.s.r + 1;
  const value = trim(sheet[XLSX.utils.encode_cell(merged.s)].v);
  assert.ok(value.length > 0);
  assert.deepEqual(
    Object.values(programa.cafe.find((p) => p.id === `cafe-${row}`).dosagens),
    Array(5).fill(value),
  );
});

test("calendários e nutrientes preservam todos os produtos, categorias e condições", () => {
  const w = workbook();
  for (const [sheet, key] of [
    ["Tratamento Café Adulto", "calendarioAdulto"],
    ["Café Formação", "calendarioFormacao"],
  ]) {
    const rows = XLSX.utils.sheet_to_json(w.Sheets[sheet], { header: 1, raw: false, defval: "" });
    programa[key].forEach((janela, i) => {
      assert.equal(janela.descricao, trim(rows[0][i * 2]));
      assert.equal(janela.janela, janela.descricao);
      assert.deepEqual(
        janela.categorias.flatMap((c) => c.produtos),
        rows
          .slice(1)
          .map((r) => trim(r[i * 2 + 1]))
          .filter(Boolean),
      );
      assert.deepEqual(
        janela.categorias.map((c) => c.categoria),
        rows
          .slice(1)
          .map((r) => trim(r[i * 2]))
          .filter(Boolean),
      );
    });
  }
  const rows = XLSX.utils.sheet_to_json(w.Sheets["Nutrientes Individuais"], {
    header: 1,
    raw: false,
  });
  assert.deepEqual(
    programa.nutrientes.flatMap((n) => n.produtos),
    rows.map((r) => trim(r[1])).filter(Boolean),
  );
});

test("upload lê Excel binário e JSON completo; rejeita base parcial", async () => {
  const xlsx = await lerArquivoPrograma(new File([bytes], "Programa de Uso Geral.xlsx"));
  assert.deepEqual(xlsx.cafe, programa.cafe);
  const uploaded = await lerArquivoPrograma(new File([JSON.stringify(programa)], "programa.json"));
  assert.deepEqual(uploaded.calendarioAdulto, programa.calendarioAdulto);
  await assert.rejects(
    () => lerArquivoPrograma(new File(['{"cafe":[]}'], "incompleto.json")),
    /inválida ou incompleta/,
  );
  await assert.rejects(() => lerArquivoPrograma(new File([bytes], "arquivo.txt")), /Selecione/);
});

test("abas, cabeçalhos e fórmulas inválidas interrompem a importação", () => {
  const missing = workbook();
  delete missing.Sheets["Café Formação"];
  assert.throws(() => importarProgramaExcel(missing), /Café Formação/);
  const header = workbook();
  header.Sheets["Café"].H1 = { t: "s", v: "Coluna incorreta" };
  assert.throws(() => importarProgramaExcel(header), /unidades de aplicação/);
  const error = workbook();
  error.Sheets["Café"].F2 = { t: "e", v: 23, w: "#REF!" };
  assert.throws(() => importarProgramaExcel(error), /Café!F2/);
});

let fixtureId = 0;
async function storeFixture(t) {
  const values = new Map();
  const events = new EventTarget();
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.localStorage;
  globalThis.window = events;
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  t.after(() => {
    globalThis.window = previousWindow;
    globalThis.localStorage = previousStorage;
  });
  const url = moduleUrl("programa-store", {
    "@/data/programa2026.json": encode(`export default ${JSON.stringify(oficial)}`),
    "./programa-schema": schemaUrl,
  });
  const store = await import(url + `#fixture${fixtureId++}`);
  return { store, values, events, key: "guia_agronomico_programa_data" };
}

test("cache antigo ou incompleto não sobrepõe a planilha oficial e não é apagado", async (t) => {
  const { store, values, key } = await storeFixture(t);
  const old = JSON.stringify({ ...programa, versaoBase: "versão-anterior" });
  values.set(key, old);
  assert.equal(store.obterProgramaAtual().hashFonte, oficial.hashFonte);
  assert.equal(values.get(key), old);
  values.set(key, JSON.stringify({ cafe: [], versaoBase: oficial.hashFonte }));
  assert.equal(store.obterProgramaAtual().cafe.length, 473);
  assert.strictEqual(store.obterProgramaAtual(), store.obterProgramaAtual());
});

test("importação atualiza snapshot, emite evento, persiste e restaura a base oficial", async (t) => {
  const { store, events } = await storeFixture(t);
  let notified = 0;
  events.addEventListener("storage_programa_atualizado", () => notified++);
  const data = structuredClone(programa);
  data.cafe[0].produto = "Produto atualizado no teste";
  store.salvarProgramaAtual(data);
  assert.equal(notified, 1);
  assert.equal(store.obterProgramaAtual().cafe[0].produto, "Produto atualizado no teste");
  assert.strictEqual(store.obterProgramaAtual(), store.obterProgramaAtual());
  assert.equal(store.obterHistoricoVersoes()[0].totalCafe, 473);
  store.restaurarProgramaPadrao();
  assert.equal(notified, 2);
  assert.equal(store.obterProgramaAtual().hashFonte, oficial.hashFonte);
});

test("erro de armazenamento ou base inválida não anuncia atualização", async (t) => {
  const { store, values, events, key } = await storeFixture(t);
  let notified = 0;
  events.addEventListener("storage_programa_atualizado", () => notified++);
  assert.throws(() => store.salvarProgramaAtual({ cafe: [] }));
  globalThis.localStorage.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  assert.throws(() => store.salvarProgramaAtual(programa), /QuotaExceededError/);
  assert.equal(values.has(key), false);
  assert.equal(notified, 0);
});
