import * as XLSX from "xlsx";
import {
  classificarPorEquivalencia,
  limparTextoPlanilha,
  normalizarTextoFamilia,
  parsearFamiliaPonto,
} from "./familia-classificador";
import type { JanelaCalendario, Nutriente, ProgramaData } from "./programa-store";

export type FamiliasComplementares = Record<string, string>;
const texto = (value: unknown): string => limparTextoPlanilha(value);
const normalizar = (value: string): string => normalizarTextoFamilia(value);

export function chaveFamilia(produto: string, fornecedor: string): string {
  return `${normalizar(produto)}|${normalizar(fornecedor)}`;
}
// Só números e faixas recebem unidade; doses escritas por extenso são preservadas.
export function formatarDosagem(value: string, unidade: string): string {
  const dose = texto(value);
  const numerica = /^\d+(?:[.,]\d+)?(?:\s*(?:a|até|[-–])\s*\d+(?:[.,]\d+)?)*$/i.test(dose);
  return numerica && unidade && !/^(na|n\.a\.?|não aplicável)$/i.test(unidade)
    ? `${dose} ${unidade}`
    : dose;
}
function linhas(workbook: XLSX.WorkBook, nome: string): string[][] {
  const sheet = workbook.Sheets[nome];
  if (!sheet) throw new Error(`A planilha precisa conter a aba “${nome}”.`);
  for (const [address, cell] of Object.entries(sheet)) {
    if (!address.startsWith("!") && cell.t === "e")
      throw new Error(`Erro de fórmula em ${nome}!${address}: ${cell.w || cell.v}.`);
  }
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: false });
  // Mesclagens horizontais de dosagem abrangem todos os estágios indicados.
  for (const merge of sheet["!merges"] || []) {
    if (
      nome === "Café" &&
      merge.s.r > 0 &&
      merge.s.r === merge.e.r &&
      merge.s.c >= 4 &&
      merge.e.c <= 10
    ) {
      const row = rows[merge.s.r];
      if (row)
        for (const col of [4, 5, 6, 8, 9]) {
          if (col >= merge.s.c && col <= merge.e.c) row[col] = row[merge.s.c];
        }
    }
  }
  return rows.map((row) => row.map(texto));
}
function coluna(headers: string[], rotulo: string, prefixo = false): number {
  const alvo = normalizar(rotulo);
  const index = headers.findIndex((header) =>
    prefixo ? normalizar(header).startsWith(alvo) : normalizar(header) === alvo,
  );
  if (index < 0) throw new Error(`Coluna obrigatória ausente: “${rotulo}”.`);
  return index;
}
function categorias(rows: string[][], col: number): JanelaCalendario["categorias"] {
  const result: JanelaCalendario["categorias"] = [];
  let atual: JanelaCalendario["categorias"][number] | undefined;
  for (const row of rows) {
    const categoria = row[col] || "";
    const produto = row[col + 1] || "";
    if (categoria) {
      atual = { categoria, produtos: [] };
      result.push(atual);
    }
    if (produto) {
      if (!atual) throw new Error(`Produto “${produto}” sem categoria no calendário.`);
      atual.produtos.push(produto);
    }
  }
  return result;
}
function calendario(workbook: XLSX.WorkBook, nome: string, prefixo: string): JanelaCalendario[] {
  const [headers = [], ...rows] = linhas(workbook, nome);
  const result: JanelaCalendario[] = [];
  for (let col = 0; col < headers.length; col += 2) {
    const descricao = headers[col] || "";
    if (descricao)
      result.push({
        id: `${prefixo}-${col}`,
        janela: descricao,
        descricao,
        categorias: categorias(rows, col),
      });
  }
  if (!result.length) throw new Error(`A aba “${nome}” não contém janelas de manejo.`);
  return result;
}
export function importarProgramaExcel(
  workbook: XLSX.WorkBook,
  familias: FamiliasComplementares = {},
): ProgramaData {
  const [hc = [], ...rc] = linhas(workbook, "Café");
  const camposCafe = {
    produto: coluna(hc, "Produto"),
    ingrediente: coluna(hc, "Ingrediente Ativo"),
    fornecedor: coluna(hc, "Fornecedor"),
    categoriaOriginal: coluna(hc, hc.some((h) => normalizar(h) === "familia") ? "Família" : "Grupo"),
    instrucoes: coluna(hc, "Instruções de Uso"),
    funcao: coluna(hc, "Função / Composição"),
    carencia: coluna(hc, "Intervalo de Segurança", true),
  };
  const estagios = [
    ["Viveiro", coluna(hc, "Dosagem Café Viveiro")],
    ["Plantio", coluna(hc, "Dosagem Café Plantio")],
    ["1 ano / Recepa", coluna(hc, "Dosagem Café 1 ano / Recepa")],
    ["Em Produção", coluna(hc, "Dosagem Café em Produção")],
    ["Esqueletado / Decotado", coluna(hc, "Dosagem Café Esqueletado / Decotado")],
  ] as const;
  const unidades = hc.flatMap((h, i) => (normalizar(h) === "unidade de aplicacao" ? [i] : []));
  if (unidades.length !== 2)
    throw new Error("A aba Café precisa das unidades de aplicação de formação e produção.");
  const cafe = rc.flatMap((row, i) => {
    if (!row.some(Boolean)) return [];
    if (!row[camposCafe.produto]) throw new Error(`Produto ausente em Café!A${i + 2}.`);
    const campos = Object.fromEntries(
      Object.entries(camposCafe).map(([key, col]) => [key, row[col] || ""]),
    ) as Record<keyof typeof camposCafe, string>;
    const unidadeFormacao = row[unidades[0]!] || "";
    const unidadeProducao = row[unidades[1]!] || "";
    const chave = "cafe|" + chaveFamilia(campos.produto, campos.fornecedor);
    const classificacao =
      parsearFamiliaPonto(familias[chave] || "") ||
      parsearFamiliaPonto(campos.categoriaOriginal) ||
      classificarPorEquivalencia({
        catalogo: "cafe",
        produto: campos.produto,
        categoriaOriginal: campos.categoriaOriginal,
        funcao: campos.funcao,
        ingrediente: campos.ingrediente,
      });
    return [
      {
        id: `cafe-${i + 2}`,
        ...campos,
        grupo: classificacao.grupo,
        linha: classificacao.linha,
        sublinha: classificacao.sublinha,
        familia: classificacao.familia,
        dosagens: Object.fromEntries(
          estagios.map(([nome, col], n) => [
            nome,
            formatarDosagem(row[col] || "", n < 3 ? unidadeFormacao : unidadeProducao),
          ]),
        ),
        unidadeFormacao,
        unidadeProducao,
      },
    ];
  });
  const [hm = [], ...rm] = linhas(workbook, "Milho e Soja");
  const camposMilho = {
    produto: coluna(hm, "Produto"),
    fornecedor: coluna(hm, "Fornecedor"),
    categoriaOriginal: coluna(hm, "Grupo", true),
    cultura: coluna(hm, "Cultura", true),
    dosagem: coluna(hm, "Dosagem recomendada"),
    instrucoes: coluna(hm, "Instruções de Uso", true),
    funcao: coluna(hm, "Função do produto"),
    composicao: coluna(hm, "Composição do produto"),
    carencia: coluna(hm, "Intervalo de Segurança", true),
  };
  const familiaMilho = hm.findIndex((h) => normalizar(h) === "familia");
  const milhoSoja = rm.flatMap((row, i) => {
    if (!row.some(Boolean)) return [];
    if (!row[camposMilho.produto]) throw new Error(`Produto ausente em Milho e Soja!A${i + 2}.`);
    const campos = Object.fromEntries(
      Object.entries(camposMilho).map(([key, col]) => [key, row[col] || ""]),
    ) as Record<keyof typeof camposMilho, string>;
    const famPlan = familiaMilho >= 0 ? row[familiaMilho] || "" : "";
    const chave = "ms|" + chaveFamilia(campos.produto, campos.fornecedor);
    const classificacao =
      parsearFamiliaPonto(famPlan) ||
      parsearFamiliaPonto(familias[chave] || "") ||
      parsearFamiliaPonto(campos.categoriaOriginal) ||
      classificarPorEquivalencia({
        catalogo: "ms",
        produto: campos.produto,
        categoriaOriginal: campos.categoriaOriginal,
        funcao: campos.funcao,
        ingrediente: campos.composicao,
        cultura: campos.cultura,
      });
    return [
      {
        id: `ms-${i + 2}`,
        ...campos,
        grupo: classificacao.grupo,
        linha: classificacao.linha,
        sublinha: classificacao.sublinha,
        familia: classificacao.familia,
      },
    ];
  });
  const nutrientes: Nutriente[] = [];
  let nutriente: Nutriente | undefined;
  for (const row of linhas(workbook, "Nutrientes Individuais")) {
    if (row[0]) {
      nutriente = { nutriente: row[0].replace(/^Se necessidade de\s+/i, ""), produtos: [] };
      nutrientes.push(nutriente);
    }
    if (row[1]) {
      if (!nutriente) throw new Error(`Produto “${row[1]}” sem nutriente associado.`);
      nutriente.produtos.push(row[1]);
    }
  }
  if (!cafe.length || !milhoSoja.length || !nutrientes.length)
    throw new Error("A planilha contém tabelas obrigatórias vazias.");
  return {
    cafe,
    milhoSoja,
    nutrientes,
    calendarioAdulto: calendario(workbook, "Tratamento Café Adulto", "adulto"),
    calendarioFormacao: calendario(workbook, "Café Formação", "form"),
  };
}
