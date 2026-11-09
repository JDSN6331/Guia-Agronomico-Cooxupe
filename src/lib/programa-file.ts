import * as XLSX from "xlsx";
import familias from "@/data/familias-complementares.json";
import { importarProgramaExcel } from "./programa-import";
import { programaSchema } from "./programa-schema";
import type { ProgramaData } from "./programa-store";

export async function lerArquivoPrograma(
  arquivo: Pick<File, "name" | "text" | "arrayBuffer">,
): Promise<ProgramaData> {
  let data: unknown;
  if (/\.json$/i.test(arquivo.name)) {
    data = JSON.parse(await arquivo.text());
  } else if (/\.xlsx?$/i.test(arquivo.name)) {
    const workbook = XLSX.read(await arquivo.arrayBuffer(), { type: "array" });
    data = importarProgramaExcel(workbook, familias);
  } else {
    throw new Error("Selecione o Programa de Uso Geral completo em Excel (.xlsx ou .xls) ou JSON.");
  }
  const resultado = programaSchema.safeParse(data);
  if (!resultado.success) {
    const erro = resultado.error.issues[0];
    throw new Error(
      `Base inválida ou incompleta: verifique ${erro?.path.join(".") || "as tabelas"}. Envie todos os catálogos, nutrientes e calendários.`,
    );
  }
  return {
    ...resultado.data,
    arquivoFonte: arquivo.name,
    versao: `Importação local — ${arquivo.name}`,
    atualizadoEm: new Date().toISOString(),
  };
}
