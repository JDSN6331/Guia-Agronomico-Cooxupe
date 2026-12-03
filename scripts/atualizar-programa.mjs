import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { stripTypeScriptTypes } from "node:module";
import XLSX from "xlsx";

const root = new URL("../", import.meta.url);
const moduleCache = new Map();

async function carregar(nome, substituciones = {}) {
  if (moduleCache.has(nome)) return moduleCache.get(nome);
  let source = stripTypeScriptTypes(
    await readFile(new URL(`src/lib/${nome}.ts`, root), "utf8"),
  );
  for (const [spec, resolved] of Object.entries(substituciones)) {
    source = source.replaceAll(JSON.stringify(spec), JSON.stringify(resolved));
  }
  const url = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
  moduleCache.set(nome, url);
  return url;
}

const classificadorUrl = await carregar("familia-classificador");
const programaImportUrl = await carregar("programa-import", {
  xlsx: import.meta.resolve("xlsx"),
  "./familia-classificador": classificadorUrl,
});
const familiasImportUrl = await carregar("familias-import", {
  xlsx: import.meta.resolve("xlsx"),
  "./familia-classificador": classificadorUrl,
});
const schemaUrl = await carregar("programa-schema", {
  zod: import.meta.resolve("zod"),
});

const { importarProgramaExcel } = await import(programaImportUrl);
const { importarFamiliasComerciaisExcel } = await import(familiasImportUrl);
const { programaSchema } = await import(schemaUrl);

const arquivoFonte = "Programa de Uso Geral.xlsx";
const arquivoFamilias = "Família Comercial Insumos.xlsx";

const [bytesPrograma, bytesFamilias] = await Promise.all([
  readFile(new URL(arquivoFonte, root)),
  readFile(new URL(arquivoFamilias, root)),
]);

const hashFonte = createHash("sha256").update(bytesPrograma).digest("hex");
const hashFamilias = createHash("sha256").update(bytesFamilias).digest("hex");

const workbookPrograma = XLSX.read(bytesPrograma, { type: "buffer" });
const workbookFamilias = XLSX.read(bytesFamilias, { type: "buffer" });

const dataModificacao = (wb) => {
  const modified = wb.Props?.ModifiedDate;
  return modified && !Number.isNaN(new Date(modified).getTime())
    ? new Date(modified).toISOString()
    : undefined;
};

const baseInicial = importarProgramaExcel(workbookPrograma, {});
const { mapaComplementar } = importarFamiliasComerciaisExcel(workbookFamilias, baseInicial);
const programa = importarProgramaExcel(workbookPrograma, mapaComplementar);
const atualizadoEm = dataModificacao(workbookPrograma);

const dataPrograma = programaSchema.parse({
  versao: `Geral ${hashFonte.slice(0, 12)} (Oficial)`,
  ...(atualizadoEm ? { atualizadoEm } : {}),
  arquivoFonte,
  hashFonte,
  ...programa,
});

const atualizadoEmFamilias = dataModificacao(workbookFamilias);
const { catalogo: catalogoFamilias } = importarFamiliasComerciaisExcel(
  workbookFamilias,
  dataPrograma,
  {
    arquivoFonte: arquivoFamilias,
    hashFonte: hashFamilias,
    ...(atualizadoEmFamilias ? { atualizadoEm: atualizadoEmFamilias } : {}),
  },
);

const historicoDestino = new URL("src/data/historico-versoes.json", root);
const historicoAtual = JSON.parse(await readFile(historicoDestino, "utf8").catch(() => "[]"));
const idAtual = `versao-oficial-${hashFonte.slice(0, 12)}-${hashFamilias.slice(0, 12)}`;
const versaoAtual = `Geral ${hashFonte.slice(0, 12)} · Famílias ${hashFamilias.slice(0, 12)} (Oficial)`;

const indiceExistente = Array.isArray(historicoAtual)
  ? historicoAtual.findIndex((item) => item && item.id === idAtual)
  : -1;

const resumoAtual = `Atualização oficial automática: ${dataPrograma.cafe.length} produtos de Café, ${dataPrograma.milhoSoja.length} de Milho e Soja e ${catalogoFamilias.totalFamilias} famílias (${catalogoFamilias.totalProdutos.toLocaleString("pt-BR")} itens mapeados fielmente da coluna NOVA FAMILIA, de ${catalogoFamilias.totalItens.toLocaleString("pt-BR")} linhas na planilha).`;

let historicoProximo;
if (indiceExistente >= 0) {
  historicoProximo = historicoAtual.map((item, idx) =>
    idx === indiceExistente
      ? {
          ...item,
          totalCafe: dataPrograma.cafe.length,
          totalMilhoSoja: dataPrograma.milhoSoja.length,
          totalFamilias: catalogoFamilias.totalFamilias,
          resumo: resumoAtual,
        }
      : item,
  );
} else {
  const novoRegistro = {
    id: idAtual,
    nomeArquivo: `${arquivoFonte} + ${arquivoFamilias}`,
    versao: versaoAtual,
    dataEnvio: new Date().toISOString(),
    enviadoPor: "Sistema (Atualização Oficial)",
    totalCafe: dataPrograma.cafe.length,
    totalMilhoSoja: dataPrograma.milhoSoja.length,
    totalFamilias: catalogoFamilias.totalFamilias,
    resumo: resumoAtual,
  };
  historicoProximo = [novoRegistro, ...(Array.isArray(historicoAtual) ? historicoAtual : [])];
}

const saidas = [
  [new URL("src/data/familias-complementares.json", root), JSON.stringify(mapaComplementar, null, 2) + "\n"],
  [new URL("src/data/programa2026.json", root), JSON.stringify(dataPrograma, null, 2) + "\n"],
  [new URL("src/data/familias-comerciais.json", root), JSON.stringify(catalogoFamilias, null, 2) + "\n"],
  [historicoDestino, JSON.stringify(historicoProximo, null, 2) + "\n"],
];

const check = process.argv.includes("--check");
for (const [destino, output] of saidas) {
  const atual = await readFile(destino, "utf8").catch(() => "");
  if (check) {
    if (atual !== output)
      throw new Error(`A base ${destino.pathname.split("/").pop()} está desatualizada. Execute npm run atualizar:programa.`);
  } else if (atual !== output) {
    await writeFile(destino, output);
  }
}

console.log(
  `${arquivoFonte}: ${programa.cafe.length} produtos de café, ${programa.milhoSoja.length} de milho/soja, ${programa.nutrientes.length} nutrientes e ${programa.calendarioAdulto.length + programa.calendarioFormacao.length} janelas. SHA-256: ${hashFonte}`,
);
console.log(
  `${arquivoFamilias}: ${catalogoFamilias.totalItens} itens em ${catalogoFamilias.totalFamilias} famílias (${catalogoFamilias.totalGrupos} grupos, ${catalogoFamilias.totalLinhas} linhas). SHA-256: ${hashFamilias}`,
);
