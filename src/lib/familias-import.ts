import * as XLSX from "xlsx";
import {
  canonizarTriplaFamilia,
  classificarPorEquivalencia,
  limparTextoPlanilha,
  normalizarTextoFamilia,
  parsearFamiliaPonto,
  type ClassificacaoFamilia,
} from "./familia-classificador";
import type { ProgramaData } from "./programa-store";

export type CulturaAplicacaoItem = {
  cultura: string;
  dosagem?: string | undefined;
  aplicacoes?: string | undefined;
  inicio?: string | undefined;
  fim?: string | undefined;
};

export type ItemComercial = {
  item: string;
  descricao: string;
  fornecedor: string;
  grupo: string;
  linha: string;
  sublinha: string;
  familia: string;
  culturas: CulturaAplicacaoItem[];
  cafeIds: string[];
  milhoSojaIds: string[];
};

export type SublinhaComercial = {
  sublinha: string;
  familia: string;
  totalItens: number;
  cafeIds: string[];
  milhoSojaIds: string[];
  itens: ItemComercial[];
};

export type LinhaComercial = {
  linha: string;
  totalSublinhas: number;
  totalItens: number;
  sublinhas: SublinhaComercial[];
};

export type GrupoComercial = {
  grupo: string;
  totalLinhas: number;
  totalSublinhas: number;
  totalItens: number;
  linhas: LinhaComercial[];
};

export type CatalogoFamiliasComerciais = {
  arquivoFonte: string;
  hashFonte: string;
  atualizadoEm?: string | undefined;
  totalItens: number;
  totalGrupos: number;
  totalLinhas: number;
  totalFamilias: number;
  grupos: GrupoComercial[];
};

type LinhaBrutaInsumo = {
  item: string;
  descricao: string;
  fornecedor: string;
  grupoRaw: string;
  linhaRaw: string;
  sublinhaRaw: string;
  familiaErpRaw: string;
  familiaPlanRaw: string;
  culturas: CulturaAplicacaoItem[];
  chaveBase: string;
  chaveSemEspaco: string;
  classificacao?: ClassificacaoFamilia | undefined;
};

const ALIAS_PRODUTO: Record<string, string> = {
  "ad spray standart": "ad spray standard",
  "cooper crop": "coppercrop",
  "copper crop": "coppercrop",
  senerade: "serenade",
  etherel: "ethrel",
  "liquei plex unix": "liqui plex unix",
  "agro mos": "agromos",
  "re leaf": "re leaf",
  "re leaf +": "re leaf +",
  nutriox: "nutrioxi",
};

const ALIAS_FORNECEDOR: Record<string, string[]> = {
  alltech: ["alltech", "improcrop"],
  improcrop: ["alltech", "improcrop"],
  corteva: ["corteva", "ctva"],
  ctva: ["corteva", "ctva"],
  ihara: ["ihara", "iharabras"],
  ourofino: ["ourofino", "ouro fino"],
  "ouro fino": ["ourofino", "ouro fino"],
  "cafe brasil": ["cafe brasil"],
  "bayer roundup": ["bayer"],
};

function normalizarTokensMatch(value: string): string {
  return normalizarTextoFamilia(value)
    .replace(/®|™/g, " ")
    .replace(/[^a-z0-9%+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extrairNomeBaseProduto(nome: string): string {
  let s = normalizarTextoFamilia(nome)
    .replace(/\([^)]*saiu de linha[^)]*\)/gi, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/®|™/g, " ");

  s = s.replace(
    /^(?:inseticida e acaricida|inseticida e fungicida|fungicida e acaricida|fungicida e nematicida biologico|fungicida biologico|regulador de crescimento|espalhante adesivo|condicionador de solo|fertilizante foliar|fertilizanter foliar|fertilizante|herbicida|fungicida|inseticida|acaricida|nematicida|bactericida|adjuvante|inoculante biologico|inoculante|semente revestida|semente milho|semente soja|semente)\s+/i,
    "",
  );
  s = s.replace(/\b\d+(?:[.,]\d+)?\s*(?:l|lt|lts|litros|kg|g|gr|ml|m|sc|saco|bag)\b.*$/i, "");
  s = s.replace(/\b(?:troca|consignado)\b.*$/i, "");
  s = s.replace(/\b(?:wg|wdg|sc|ec|sl|wp|ce|ew|od|cs|fs|gr|sp|br|hc)\b/gi, " ");
  s = s
    .replace(/[^a-z0-9+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (s in ALIAS_PRODUTO) s = ALIAS_PRODUTO[s]!;
  return s;
}

function fornecedoresCompativeis(fornPrograma: string, fornInsumo: string): boolean {
  const fp = normalizarTokensMatch(fornPrograma);
  const fi = normalizarTokensMatch(fornInsumo);
  if (!fp || !fi) return false;
  for (const [chave, aliases] of Object.entries(ALIAS_FORNECEDOR)) {
    if (fp.includes(chave) && aliases.some((a) => fi.includes(a))) return true;
  }
  const primeiro = fp.split(" ")[0] || "";
  return primeiro.length >= 3 && fi.includes(primeiro);
}

function normalizarCultura(raw: string): string {
  const c = limparTextoPlanilha(raw);
  if (!c || /^n\/?a$/i.test(c)) return "";
  if (/^cafe$/i.test(normalizarTextoFamilia(c))) return "Café";
  if (/^soja$/i.test(normalizarTextoFamilia(c))) return "Soja";
  if (/^milho$/i.test(normalizarTextoFamilia(c))) return "Milho";
  return c;
}

function lerCulturasLinha(row: string[]): CulturaAplicacaoItem[] {
  const blocos = [
    [8, 9, 10, 11, 12],
    [14, 15, 16, 18, 19],
    [21, 22, 23, 25, 26],
  ] as const;
  const culturas: CulturaAplicacaoItem[] = [];
  for (const [cCol, dCol, aCol, iCol, fCol] of blocos) {
    const cultura = normalizarCultura(row[cCol] || "");
    if (!cultura) continue;
    const dosagem = limparTextoPlanilha(row[dCol]);
    const aplicacoes = limparTextoPlanilha(row[aCol]);
    const inicio = limparTextoPlanilha(row[iCol]);
    const fim = limparTextoPlanilha(row[fCol]);
    if (culturas.length === 0 || dosagem || inicio || fim || aplicacoes) {
      culturas.push({
        cultura,
        ...(dosagem ? { dosagem } : {}),
        ...(aplicacoes ? { aplicacoes } : {}),
        ...(inicio ? { inicio } : {}),
        ...(fim ? { fim } : {}),
      });
    }
  }
  return culturas;
}

function ehSementeProduto(nome: string, categoria?: string): boolean {
  const p = normalizarTextoFamilia(nome);
  const c = normalizarTextoFamilia(categoria || "");
  return (
    p.startsWith("semente") ||
    c.startsWith("semente") ||
    (c.includes("sementes") && !c.includes("tratamento"))
  );
}

function ehSublinhaCafe(sublinha: string): boolean {
  const s = normalizarTextoFamilia(sublinha);
  return (
    s.includes("cafe") ||
    s.includes("florada") ||
    s.includes("ferrugem") ||
    s.includes("bicho mineiro") ||
    s.includes("broca") ||
    s.includes("maturador")
  );
}

function ehSublinhaGraos(sublinha: string): boolean {
  const s = normalizarTextoFamilia(sublinha);
  return (
    s.includes("milho") ||
    s.includes("soja") ||
    s.includes("feijao") ||
    s.includes("cereais") ||
    s.includes("tratamento sementes") ||
    s.includes("dessecacao") ||
    s.includes("mofo branco")
  );
}

function escolherMelhorFamilia(
  candidatos: LinhaBrutaInsumo[],
  catalogo: "cafe" | "ms",
  fornecedor: string,
  categoriaOriginal?: string,
): ClassificacaoFamilia | null {
  if (candidatos.length === 0) return null;

  let pool = candidatos.filter(
    (c) => c.classificacao && normalizarTextoFamilia(c.classificacao.familia) !== "",
  );
  if (pool.length === 0) return null;

  const ativos = pool.filter(
    (c) => !normalizarTextoFamilia(c.classificacao!.familia).includes("fora de linha"),
  );
  if (ativos.length > 0) pool = ativos;

  const naoConsignados = pool.filter(
    (c) => !normalizarTextoFamilia(c.classificacao!.familia).includes("consignado"),
  );
  if (naoConsignados.length > 0) pool = naoConsignados;

  if (fornecedor) {
    const porForn = pool.filter((c) => fornecedoresCompativeis(fornecedor, c.fornecedor));
    if (porForn.length > 0) pool = porForn;
  }

  const catNorm = normalizarTextoFamilia(categoriaOriginal || "");
  if (catalogo === "cafe") {
    if (catNorm.includes("solo")) {
      const solo = pool.filter((c) => normalizarTextoFamilia(c.classificacao!.sublinha).includes("solo"));
      if (solo.length > 0) pool = solo;
    } else if (catNorm.includes("folha")) {
      const folha = pool.filter((c) => !normalizarTextoFamilia(c.classificacao!.sublinha).includes("solo"));
      if (folha.length > 0) pool = folha;
    }
    const prefCafe = pool.filter((c) => ehSublinhaCafe(c.classificacao!.sublinha));
    if (prefCafe.length > 0) pool = prefCafe;
  } else {
    const prefGraos = pool.filter((c) => ehSublinhaGraos(c.classificacao!.sublinha));
    if (prefGraos.length > 0) pool = prefGraos;
  }

  const contagem = new Map<string, { cls: ClassificacaoFamilia; qtd: number }>();
  for (const c of pool) {
    const cls = c.classificacao!;
    const atual = contagem.get(cls.familia);
    if (atual) atual.qtd += 1;
    else contagem.set(cls.familia, { cls, qtd: 1 });
  }
  return Array.from(contagem.values()).sort((a, b) => b.qtd - a.qtd)[0]?.cls || null;
}

export function importarFamiliasComerciaisExcel(
  workbook: XLSX.WorkBook,
  programa?: ProgramaData,
  metadados?: { arquivoFonte?: string; hashFonte?: string; atualizadoEm?: string },
): {
  catalogo: CatalogoFamiliasComerciais;
  mapaComplementar: Record<string, string>;
} {
  const sheet = workbook.Sheets["Insumos"];
  if (!sheet) throw new Error("A planilha de famílias precisa conter a aba “Insumos”.");

  const rows = XLSX.utils
    .sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: false })
    .slice(1)
    .map((row) => row.map(limparTextoPlanilha));

  const brutos: LinhaBrutaInsumo[] = [];
  const porBase = new Map<string, LinhaBrutaInsumo[]>();
  const porSemEspaco = new Map<string, LinhaBrutaInsumo[]>();

  for (const row of rows) {
    const item = row[0] || "";
    const descricao = row[1] || "";
    if (!descricao) continue;

    const grupoRaw = row[3] || "";
    const linhaRaw = row[4] || "";
    const sublinhaRaw = row[5] || "";
    const familiaErpRaw = row[27] || "";
    const familiaPlanRaw = row[30] || "";
    const fornecedor = row[2] || "";
    const chaveBase = extrairNomeBaseProduto(descricao);
    const chaveSemEspaco = chaveBase.replace(/\s+/g, "");

    const entrada: LinhaBrutaInsumo = {
      item,
      descricao,
      fornecedor,
      grupoRaw,
      linhaRaw,
      sublinhaRaw,
      familiaErpRaw,
      familiaPlanRaw,
      culturas: lerCulturasLinha(row),
      chaveBase,
      chaveSemEspaco,
    };

    if (grupoRaw) {
      entrada.classificacao = canonizarTriplaFamilia(grupoRaw, linhaRaw, sublinhaRaw);
    }

    brutos.push(entrada);
    if (chaveBase) {
      const lista = porBase.get(chaveBase);
      if (lista) lista.push(entrada);
      else porBase.set(chaveBase, [entrada]);
    }
    if (chaveSemEspaco) {
      const lista = porSemEspaco.get(chaveSemEspaco);
      if (lista) lista.push(entrada);
      else porSemEspaco.set(chaveSemEspaco, [entrada]);
    }
  }

  // Resolve as 46 linhas sem NOVO GRUPO na planilha comercial
  for (const entrada of brutos) {
    if (entrada.classificacao) continue;

    const irmaos = [
      ...(porBase.get(entrada.chaveBase) || []),
      ...(porSemEspaco.get(entrada.chaveSemEspaco) || []),
    ].filter((i) => i.classificacao);

    const irmaoMatch = escolherMelhorFamilia(irmaos, "ms", entrada.fornecedor);
    if (irmaoMatch) {
      entrada.classificacao = irmaoMatch;
      continue;
    }

    const viaPlan = parsearFamiliaPonto(entrada.familiaPlanRaw);
    if (viaPlan) {
      entrada.classificacao = viaPlan;
      continue;
    }

    if (entrada.fornecedor) {
      const viaErp = parsearFamiliaPonto(entrada.familiaErpRaw);
      if (viaErp) {
        entrada.classificacao = viaErp;
        continue;
      }
    }

    entrada.classificacao = classificarPorEquivalencia({
      catalogo: "cafe",
      produto: entrada.descricao,
    });
  }

  // Mapeia produtos do Programa de Uso Geral <-> SKUs comerciais
  const mapaComplementar: Record<string, string> = {};
  const skuCafeIds = new Map<LinhaBrutaInsumo, Set<string>>();
  const skuMsIds = new Map<LinhaBrutaInsumo, Set<string>>();

  const buscarCandidatos = (produto: string, ehSemente: boolean): LinhaBrutaInsumo[] => {
    const base = extrairNomeBaseProduto(produto);
    if (!base) return [];
    const semEsp = base.replace(/\s+/g, "");
    const baseSemNum = base.replace(/\b\d+\b/g, " ").replace(/\s+/g, " ").trim();
    const semEspNum = baseSemNum.replace(/\s+/g, "");

    let cands = porBase.get(base) || porSemEspaco.get(semEsp) || [];
    if (cands.length === 0 && baseSemNum.length >= 4) {
      cands = porBase.get(baseSemNum) || porSemEspaco.get(semEspNum) || [];
    }
    if (!ehSemente) {
      cands = cands.filter((c) => c.classificacao?.grupo !== "Sementes");
    }
    return cands;
  };

  const chaveProd = (produto: string, fornecedor: string) =>
    `${normalizarTextoFamilia(produto)}|${normalizarTextoFamilia(fornecedor)}`;

  if (programa) {
    for (const p of programa.cafe) {
      const catOrig = p.categoriaOriginal || p.familia || p.grupo;
      const cands = buscarCandidatos(p.produto, ehSementeProduto(p.produto, catOrig));
      const melhor = escolherMelhorFamilia(cands, "cafe", p.fornecedor || "", catOrig);
      if (melhor) {
        mapaComplementar[`cafe|${chaveProd(p.produto, p.fornecedor || "")}`] = melhor.familia;
        for (const c of cands) {
          if (
            c.classificacao?.familia === melhor.familia &&
            (!p.fornecedor || fornecedoresCompativeis(p.fornecedor, c.fornecedor))
          ) {
            let set = skuCafeIds.get(c);
            if (!set) {
              set = new Set<string>();
              skuCafeIds.set(c, set);
            }
            set.add(p.id);
          }
        }
      }
    }

    for (const p of programa.milhoSoja) {
      const catOrig = p.categoriaOriginal || p.grupo;
      const cands = buscarCandidatos(p.produto, ehSementeProduto(p.produto, catOrig));
      const melhor = escolherMelhorFamilia(cands, "ms", p.fornecedor || "", catOrig);
      if (melhor) {
        mapaComplementar[`ms|${chaveProd(p.produto, p.fornecedor || "")}`] = melhor.familia;
        for (const c of cands) {
          if (
            c.classificacao?.familia === melhor.familia &&
            (!p.fornecedor || fornecedoresCompativeis(p.fornecedor, c.fornecedor))
          ) {
            let set = skuMsIds.get(c);
            if (!set) {
              set = new Set<string>();
              skuMsIds.set(c, set);
            }
            set.add(p.id);
          }
        }
      }
    }
  }

  // Monta árvore Grupo > Linha > Sublinha > Itens
  const gruposMap = new Map<
    string,
    Map<string, Map<string, { familia: string; itens: ItemComercial[]; cafeIds: Set<string>; milhoSojaIds: Set<string> }>>
  >();

  for (const entrada of brutos) {
    const cls = entrada.classificacao!;
    const itemCafeIds = Array.from(skuCafeIds.get(entrada) || []);
    const itemMsIds = Array.from(skuMsIds.get(entrada) || []);

    const itemObj: ItemComercial = {
      item: entrada.item,
      descricao: entrada.descricao,
      fornecedor: entrada.fornecedor,
      grupo: cls.grupo,
      linha: cls.linha,
      sublinha: cls.sublinha,
      familia: cls.familia,
      culturas: entrada.culturas,
      cafeIds: itemCafeIds,
      milhoSojaIds: itemMsIds,
    };

    let linhasMap = gruposMap.get(cls.grupo);
    if (!linhasMap) {
      linhasMap = new Map();
      gruposMap.set(cls.grupo, linhasMap);
    }
    let sublinhasMap = linhasMap.get(cls.linha);
    if (!sublinhasMap) {
      sublinhasMap = new Map();
      linhasMap.set(cls.linha, sublinhasMap);
    }
    let bucket = sublinhasMap.get(cls.sublinha);
    if (!bucket) {
      bucket = { familia: cls.familia, itens: [], cafeIds: new Set(), milhoSojaIds: new Set() };
      sublinhasMap.set(cls.sublinha, bucket);
    }
    bucket.itens.push(itemObj);
    for (const id of itemCafeIds) bucket.cafeIds.add(id);
    for (const id of itemMsIds) bucket.milhoSojaIds.add(id);
  }

  // Se alguma ficha do programa também casar pela família canônica final (incluindo classificações por equivalência),
  // garante que a sublinha também aponte para todas as fichas técnicas daquela família
  if (programa) {
    const cafePorFam = new Map<string, string[]>();
    for (const p of programa.cafe) {
      if (!p.familia) continue;
      const arr = cafePorFam.get(p.familia);
      if (arr) arr.push(p.id);
      else cafePorFam.set(p.familia, [p.id]);
    }
    const msPorFam = new Map<string, string[]>();
    for (const p of programa.milhoSoja) {
      if (!p.familia) continue;
      const arr = msPorFam.get(p.familia);
      if (arr) arr.push(p.id);
      else msPorFam.set(p.familia, [p.id]);
    }
    for (const linhasMap of gruposMap.values()) {
      for (const sublinhasMap of linhasMap.values()) {
        for (const bucket of sublinhasMap.values()) {
          for (const id of cafePorFam.get(bucket.familia) || []) bucket.cafeIds.add(id);
          for (const id of msPorFam.get(bucket.familia) || []) bucket.milhoSojaIds.add(id);
        }
      }
    }
  }

  const cmp = (a: string, b: string) => a.localeCompare(b, "pt-BR");

  let totalLinhas = 0;
  let totalFamilias = 0;
  const grupos: GrupoComercial[] = Array.from(gruposMap.entries())
    .sort(([a], [b]) => cmp(a, b))
    .map(([grupo, linhasMap]) => {
      const linhas: LinhaComercial[] = Array.from(linhasMap.entries())
        .sort(([a], [b]) => cmp(a, b))
        .map(([linha, sublinhasMap]) => {
          const sublinhas: SublinhaComercial[] = Array.from(sublinhasMap.entries())
            .sort(([a], [b]) => cmp(a, b))
            .map(([sublinha, bucket]) => {
              bucket.itens.sort((a, b) => cmp(a.descricao, b.descricao));
              return {
                sublinha,
                familia: bucket.familia,
                totalItens: bucket.itens.length,
                cafeIds: Array.from(bucket.cafeIds),
                milhoSojaIds: Array.from(bucket.milhoSojaIds),
                itens: bucket.itens,
              };
            });
          totalFamilias += sublinhas.length;
          return {
            linha,
            totalSublinhas: sublinhas.length,
            totalItens: sublinhas.reduce((acc, s) => acc + s.totalItens, 0),
            sublinhas,
          };
        });
      totalLinhas += linhas.length;
      return {
        grupo,
        totalLinhas: linhas.length,
        totalSublinhas: linhas.reduce((acc, l) => acc + l.totalSublinhas, 0),
        totalItens: linhas.reduce((acc, l) => acc + l.totalItens, 0),
        linhas,
      };
    });

  const catalogo: CatalogoFamiliasComerciais = {
    arquivoFonte: metadados?.arquivoFonte || "Família Comercial Insumos.xlsx",
    hashFonte: metadados?.hashFonte || "",
    ...(metadados?.atualizadoEm ? { atualizadoEm: metadados.atualizadoEm } : {}),
    totalItens: brutos.length,
    totalGrupos: grupos.length,
    totalLinhas,
    totalFamilias,
    grupos,
  };

  return { catalogo, mapaComplementar };
}
