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
const familiasComerciais = json("../src/data/familias-comerciais.json");
const historicoOficial = json("../src/data/historico-versoes.json");

function moduleUrl(name, imports = {}) {
  let source = stripTypeScriptTypes(
    readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8"),
  );
  for (const [spec, url] of Object.entries(imports))
    source = source.replaceAll(JSON.stringify(spec), JSON.stringify(url));
  return encode(source);
}

const classificadorUrl = moduleUrl("familia-classificador");
const parserUrl = moduleUrl("programa-import", {
  xlsx: import.meta.resolve("xlsx"),
  "./familia-classificador": classificadorUrl,
});
const familiasImportUrl = moduleUrl("familias-import", {
  xlsx: import.meta.resolve("xlsx"),
  "./familia-classificador": classificadorUrl,
});
const schemaUrl = moduleUrl("programa-schema", { zod: import.meta.resolve("zod") });

const { limparTextoPlanilha } = await import(classificadorUrl);
const { importarProgramaExcel, formatarDosagem } = await import(parserUrl);
const { importarFamiliasComerciaisExcel } = await import(familiasImportUrl);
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
const bytesFamilias = readFileSync(new URL("../Família Comercial Insumos.xlsx", import.meta.url));
const workbook = () => XLSX.read(bytes, { type: "buffer" });
const workbookFamilias = () => XLSX.read(bytesFamilias, { type: "buffer" });
const programa = importarProgramaExcel(workbook(), familias);
const trim = (value) => limparTextoPlanilha(value);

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
    [483, 522, 5, 8, 3],
  );
  assert.equal(programaSchema.safeParse(oficial).success, true);
});

test("todos os campos dos catálogos conferem com as células da fonte e possuem família padronizada", () => {
  const w = workbook();
  for (const [name, key, fields] of [
    [
      "Café",
      "cafe",
      {
        produto: 0,
        ingrediente: 1,
        fornecedor: 2,
        categoriaOriginal: 3,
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
        categoriaOriginal: 2,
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
      const item = programa[key][i];
      assert.ok(item.grupo, `${name} linha ${i + 2} sem grupo`);
      assert.ok(item.linha, `${name} linha ${i + 2} sem linha`);
      assert.ok(item.sublinha, `${name} linha ${i + 2} sem sublinha`);
      assert.equal(
        item.familia,
        `${item.grupo}.${item.linha}.${item.sublinha}`,
        `${name} linha ${i + 2} família fora do padrão Grupo.Linha.Sublinha`,
      );
    });
  }
});

test("catálogo de famílias comerciais corresponde à planilha Família Comercial Insumos.xlsx", () => {
  const hashEsperado = createHash("sha256").update(bytesFamilias).digest("hex");
  assert.equal(familiasComerciais.hashFonte, hashEsperado);

  const wbFam = workbookFamilias();
  const { catalogo } = importarFamiliasComerciaisExcel(wbFam, oficial, {
    arquivoFonte: "Família Comercial Insumos.xlsx",
    hashFonte: hashEsperado,
  });
  assert.equal(familiasComerciais.totalItens, 5144);
  assert.equal(catalogo.totalItens, 5144);
  assert.equal(familiasComerciais.totalProdutos, 5093);
  assert.equal(catalogo.totalProdutos, 5093);
  assert.equal(familiasComerciais.totalGrupos, catalogo.totalGrupos);
  assert.equal(familiasComerciais.totalFamilias, 255);
  assert.equal(catalogo.totalFamilias, 255);
  assert.equal(familiasComerciais.familias.length, familiasComerciais.totalFamilias);
  assert.deepEqual(familiasComerciais.familias, catalogo.familias);

  // Conta diretamente da aba "Insumos" (coluna NOVA FAMILIA) para provar zero divergência em todos os grupos
  const rowsInsumos = XLSX.utils
    .sheet_to_json(wbFam.Sheets["Insumos"], { header: 1, raw: false, defval: "" })
    .slice(1);
  const esperadoPorFamilia = new Map();
  for (const row of rowsInsumos) {
    const desc = trim(row[1]);
    if (!desc) continue;
    const gRaw = trim(row[6]);
    const partes = gRaw.split(".").map((p) => p.trim());
    if (!gRaw || gRaw === ".." || partes.length !== 3 || partes.some((p) => !p)) continue;
    const key = `${partes[0]}.${partes[1]}.${partes[2]}`.toLowerCase();
    esperadoPorFamilia.set(key, (esperadoPorFamilia.get(key) || 0) + 1);
  }
  assert.equal(familiasComerciais.familias.length, esperadoPorFamilia.size);

  const cafeNomes = new Set(oficial.cafe.map((p) => p.produto));
  const msNomes = new Set(oficial.milhoSoja.map((p) => p.produto));
  const familiasChaves = new Set();

  for (const f of familiasComerciais.familias) {
    assert.ok(f.grupo);
    assert.ok(f.linha);
    assert.ok(f.sublinha);
    assert.equal(f.familia, `${f.grupo}.${f.linha}.${f.sublinha}`);
    const fn = f.familia.toLowerCase();
    assert.equal(familiasChaves.has(fn), false, `Colisão case-insensitive de família: ${f.familia}`);
    familiasChaves.add(fn);
    const esperado = esperadoPorFamilia.get(fn);
    assert.equal(
      f.produtos.length,
      esperado,
      `Divergência de contagem na família ${f.familia}: app=${f.produtos.length}, planilha=${esperado}`,
    );
    assert.equal(f.totalSkus, f.produtos.length);
    for (const prod of f.produtos) {
      assert.equal(
        "item" in prod,
        false,
        `Código de item não deve ser exposto em ${f.familia}: ${prod.nome}`,
      );
      assert.ok(prod.nome, `Produto sem nome em ${f.familia}`);
      if (prod.buscaCafe) assert.ok(cafeNomes.has(prod.buscaCafe), `buscaCafe inválida: ${prod.buscaCafe}`);
      if (prod.buscaMilhoSoja)
        assert.ok(msNomes.has(prod.buscaMilhoSoja), `buscaMilhoSoja inválida: ${prod.buscaMilhoSoja}`);
    }
  }

  const acidoHumico = familiasComerciais.familias.find(
    (f) => f.familia.toLowerCase() === "condicionador de solo.bioestimulantes.ácido húmico e fúlvico",
  );
  const acidoHumicoMp = familiasComerciais.familias.find(
    (f) => f.familia.toLowerCase() === "condicionador de solo - mp.bioestimulantes.ácido húmico e fúlvico",
  );
  assert.equal(acidoHumico?.produtos.length, 24);
  assert.equal(acidoHumicoMp?.produtos.length, 1);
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
    "@/data/historico-versoes.json": encode(`export default ${JSON.stringify(historicoOficial)}`),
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
  assert.equal(store.obterProgramaAtual().cafe.length, 483);
  assert.strictEqual(store.obterProgramaAtual(), store.obterProgramaAtual());
});

test("importação atualiza snapshot, emite evento, persiste e restaura a base oficial", async (t) => {
  const { store, events } = await storeFixture(t);
  assert.ok(historicoOficial.length >= 5);
  assert.match(historicoOficial[0].dataEnvio, /^2026-12-02/);
  assert.equal(historicoOficial[0].totalCafe, 483);
  assert.equal(historicoOficial[0].totalMilhoSoja, 522);
  assert.equal(historicoOficial[0].totalFamilias, 255);
  assert.match(historicoOficial[0].nomeArquivo, /Programa de Uso Geral\.xlsx/);
  assert.match(historicoOficial[0].nomeArquivo, /Família Comercial Insumos\.xlsx/);
  assert.equal(store.obterHistoricoVersoes().length, historicoOficial.length);

  let notified = 0;
  events.addEventListener("storage_programa_atualizado", () => notified++);
  const data = structuredClone(programa);
  data.cafe[0].produto = "Produto atualizado no teste";
  store.salvarProgramaAtual(data);
  assert.equal(notified, 1);
  assert.equal(store.obterProgramaAtual().cafe[0].produto, "Produto atualizado no teste");
  assert.strictEqual(store.obterProgramaAtual(), store.obterProgramaAtual());
  assert.equal(store.obterHistoricoVersoes()[0].totalCafe, 483);
  assert.equal(store.obterHistoricoVersoes().length, historicoOficial.length + 1);
  store.restaurarProgramaPadrao();
  assert.equal(notified, 2);
  assert.equal(store.obterProgramaAtual().hashFonte, oficial.hashFonte);
  assert.equal(store.obterHistoricoVersoes().length, historicoOficial.length);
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
