import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { stripTypeScriptTypes } from "node:module";
import XLSX from "xlsx";

const root = new URL("../", import.meta.url);
async function carregar(nome, dependencia) {
  const source = stripTypeScriptTypes(
    await readFile(new URL(`src/lib/${nome}.ts`, root), "utf8"),
  ).replace(`"${dependencia}"`, JSON.stringify(import.meta.resolve(dependencia)));
  return import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
}
const { importarProgramaExcel } = await carregar("programa-import", "xlsx");
const { programaSchema } = await carregar("programa-schema", "zod");
const arquivoFonte = "Programa de Uso Geral.xlsx";
const bytes = await readFile(new URL(arquivoFonte, root));
const hashFonte = createHash("sha256").update(bytes).digest("hex");
const workbook = XLSX.read(bytes, { type: "buffer" });
const familias = JSON.parse(
  await readFile(new URL("src/data/familias-complementares.json", root), "utf8"),
);
const programa = importarProgramaExcel(workbook, familias);
const modified = workbook.Props?.ModifiedDate;
const atualizadoEm =
  modified && !Number.isNaN(new Date(modified).getTime())
    ? new Date(modified).toISOString()
    : undefined;
const data = programaSchema.parse({
  versao: `Geral ${hashFonte.slice(0, 12)} (Oficial)`,
  ...(atualizadoEm ? { atualizadoEm } : {}),
  arquivoFonte,
  hashFonte,
  ...programa,
});
const destino = new URL("src/data/programa2026.json", root);
const output = JSON.stringify(data, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if ((await readFile(destino, "utf8")) !== output)
    throw new Error("A base está desatualizada. Execute npm run atualizar:programa.");
} else if ((await readFile(destino, "utf8").catch(() => "")) !== output) {
  await writeFile(destino, output);
}
console.log(
  `${arquivoFonte}: ${programa.cafe.length} produtos de café, ${programa.milhoSoja.length} de milho/soja, ${programa.nutrientes.length} nutrientes e ${programa.calendarioAdulto.length + programa.calendarioFormacao.length} janelas. SHA-256: ${hashFonte}`,
);
