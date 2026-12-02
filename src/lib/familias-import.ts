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

export type ProdutoFamiliaComercial = {
  nome: string;
  fornecedor?: string | undefined;
  buscaCafe?: string | undefined;
  buscaMilhoSoja?: string | undefined;
  culturas?: string[] | undefined;
};

export type FamiliaComercialConsolidada = {
  grupo: string;
  linha: string;
  sublinha: string;
  familia: string;
  totalSkus: number;
  qtdCafe: number;
  qtdMilhoSoja: number;
  produtos: ProdutoFamiliaComercial[];
};

export type CatalogoFamiliasComerciais = {
  arquivoFonte: string;
  hashFonte: string;
  atualizadoEm?: string | undefined;
  totalItens: number;
  totalProdutos: number;
  totalGrupos: number;
  totalLinhas: number;
  totalFamilias: number;
  grupos: string[];
  familias: FamiliaComercialConsolidada[];
};

type LinhaBrutaInsumo = {
  item: string;
  descricao: string;
  fornecedor: string;
  culturas: string[];
  grupoRaw: string;
  linhaRaw: string;
  sublinhaRaw: string;
  familiaErpRaw: string;
  familiaPlanRaw: string;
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
  orkestrasc: "orkestra",
  "orkestra sc": "orkestra",
  avatar1: "avatar",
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

const FORNECEDOR_EXIBICAO: [RegExp, string][] = [
  [/\b(?:syngenta)\b/i, "Syngenta"],
  [/\b(?:bayer)\b/i, "Bayer"],
  [/\b(?:basf)\b/i, "Basf"],
  [/\b(?:adama)\b/i, "Adama"],
  [/\b(?:corteva|ctva)\b/i, "Corteva"],
  [/\b(?:fmc)\b/i, "FMC"],
  [/\b(?:upl)\b/i, "UPL"],
  [/\b(?:ihara|iharabras|iharabrás)\b/i, "Ihara"],
  [/\b(?:allplant)\b/i, "Allplant"],
  [/\b(?:alltech|improcrop)\b/i, "Alltech"],
  [/\b(?:stoller)\b/i, "Stoller"],
  [/\b(?:oxiquimica|oxiquímica)\b/i, "Oxiquímica"],
  [/\b(?:sipcam)\b/i, "Sipcam Nichino"],
  [/\b(?:yara)\b/i, "Yara"],
  [/\b(?:mosaic)\b/i, "Mosaic"],
  [/\b(?:icl)\b/i, "ICL"],
  [/\b(?:timac)\b/i, "Timac Agro"],
  [/\b(?:ourofino|ouro fino)\b/i, "Ourofino"],
  [/\b(?:nortox)\b/i, "Nortox"],
  [/\b(?:nufarm)\b/i, "Nufarm"],
  [/\b(?:albaugh)\b/i, "Albaugh"],
  [/\b(?:agrichem)\b/i, "Agrichem"],
  [/\b(?:valagro)\b/i, "Valagro"],
  [/\b(?:agrocp)\b/i, "AgroCP"],
  [/\b(?:vittia)\b/i, "Vittia"],
  [/\b(?:koppert)\b/i, "Koppert"],
  [/\b(?:cafe brasil|café brasil)\b/i, "Café Brasil"],
  [/\b(?:fertilizantes tocantins)\b/i, "Fertilizantes Tocantins"],
  [/\b(?:multitecnica|multitécnica)\b/i, "Multitécnica"],
  [/\b(?:yoorin)\b/i, "Yoorin"],
  [/\b(?:sumitomo)\b/i, "Sumitomo"],
  [/\b(?:rainbow)\b/i, "Rainbow"],
  [/\b(?:monsanto)\b/i, "Monsanto"],
  [/\b(?:pioneer)\b/i, "Pioneer"],
  [/\b(?:brevant)\b/i, "Brevant"],
  [/\b(?:nidera)\b/i, "Nidera"],
  [/\b(?:nk seeds)\b/i, "NK Seeds"],
  [/\b(?:cooxupe|cooxupé)\b/i, "Cooxupé"],
];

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
    .replace(/®|™/g, " ")
    .replace(/\bavatar1\b/gi, "avatar")
    .replace(/\borkestrasc\b/gi, "orkestra");

  s = s.replace(
    /^(?:inseticida e acaricida|inseticida e fungicida|fungicida e acaricida|fungicida e nematicida biologico|fungicida biologico|regulador de crescimento|espalhante adesivo|condicionador de solo|fertilizante foliar|fertilizanter foliar|fertilizante|herbicida|fungicida|inseticida|acaricida|nematicida|bactericida|adjuvante|bioestimulante|inoculante biologico|inoculante|semente revestida|semente milho|semente soja|semente)\s+/i,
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

export function limparNomeProdutoExibicao(descricao: string, grupo: string): string {
  let s = limparTextoPlanilha(descricao)
    .replace(/\bORKESTRASC\b/gi, "Orkestra SC")
    .replace(/\bAVATAR1\b/gi, "Avatar");

  s = s.replace(/\s+\bTROCA\b.*$/i, "").trim();
  for (let i = 0; i < 2; i++) {
    s = s
      .replace(
        /\s*\(\s*(?:big\s*bag|ensacado|saco|bag|balde|gal[aã]o|tambor|bombona|caixa|frasco|pacote)[^)]*\)\s*$/i,
        "",
      )
      .trim();
  }
  s = s
    .replace(
      /\s+\b(?:big\s*bag|ensacado|saco|bag|balde|gal[aã]o|tambor|bombona|frasco)\b(?:\s*\d+(?:[.,]\d+)?)?(?:\s*(?:kg|g|gr|l|lt|lts|litros|litro|ml))?.*$/i,
      "",
    )
    .trim();
  s = s
    .replace(/\s+\d+(?:[.,]\d+)?\s*(?:l|lt|lts|litros|litro|kg|g|gr|ml)\s*$/i, "")
    .trim();

  if (grupo !== "Sementes") {
    const semPrefixo = s
      .replace(
        /^(?:Inseticida e Acaricida|Inseticida e Fungicida|Fungicida e Acaricida|Fungicida e Nematicida Biológico|Fungicida Biológico|Inoculante Biológico|Regulador de Crescimento|Espalhante Adesivo|Condicionador de Solo|Fertilizante Foliar|Fertilizanter Foliar|Herbicida|Fungicida|Inseticida|Acaricida|Nematicida|Bactericida|Adjuvante|Bioestimulante|Inoculante)\s+/i,
        "",
      )
      .trim();
    if (semPrefixo && !/^\d/.test(semPrefixo)) {
      s = semPrefixo;
    }
  }

  return s || limparTextoPlanilha(descricao);
}

export function limparFornecedorExibicao(fornecedor: string): string {
  const limpo = limparTextoPlanilha(fornecedor);
  if (!limpo || /^(?:n[aã]o aplic[aá]vel|n\/?a)$/i.test(limpo)) return "";
  for (const [regex, nomeCurto] of FORNECEDOR_EXIBICAO) {
    if (regex.test(limpo)) return nomeCurto;
  }
  const reduzido = limpo
    .replace(
      /\b(?:Indústria e Comércio de Fertilizantes|Indústria e Comércio de Insumos Agropecuários|Indústria Comércio Importação e Exportação|Comércio, Representação, Importação e Exportação|Proteção de Cultivos|Indústria e Comércio|do Brasil|Ltda\.?|S\.?A\.?|S\/A|- EPP)\b/gi,
      "",
    )
    .replace(/[.,/-]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return reduzido || limpo;
}

function chaveProdutoConsolidado(nome: string): string {
  return normalizarTextoFamilia(nome)
    .replace(/[^a-z0-9+%]+/g, "")
    .trim();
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

function lerCulturasLinha(row: string[]): string[] {
  const cols = [8, 14, 21] as const;
  const set = new Set<string>();
  for (const col of cols) {
    const cultura = normalizarCultura(row[col] || "");
    if (cultura) set.add(cultura);
  }
  return Array.from(set);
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
      const solo = pool.filter((c) =>
        normalizarTextoFamilia(c.classificacao!.sublinha).includes("solo"),
      );
      if (solo.length > 0) pool = solo;
    } else if (catNorm.includes("folha")) {
      const folha = pool.filter(
        (c) => !normalizarTextoFamilia(c.classificacao!.sublinha).includes("solo"),
      );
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
      culturas: lerCulturasLinha(row),
      grupoRaw,
      linhaRaw,
      sublinhaRaw,
      familiaErpRaw,
      familiaPlanRaw,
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

  // Resolve as linhas sem NOVO GRUPO na planilha comercial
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
  const skuCafeNome = new Map<LinhaBrutaInsumo, string>();
  const skuMsNome = new Map<LinhaBrutaInsumo, string>();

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
            skuCafeNome.set(c, p.produto);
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
            skuMsNome.set(c, p.produto);
          }
        }
      }
    }
  }

  // Consolida por Família Comercial (Grupo.Linha.Sublinha) -> Produtos únicos
  type BucketProduto = {
    nome: string;
    fornecedor: string;
    buscaCafe?: string | undefined;
    buscaMilhoSoja?: string | undefined;
    culturas: Set<string>;
  };

  type BucketFamilia = {
    grupo: string;
    linha: string;
    sublinha: string;
    familia: string;
    totalSkus: number;
    produtos: Map<string, BucketProduto>;
  };

  const familiasMap = new Map<string, BucketFamilia>();
  const garantirFamilia = (cls: ClassificacaoFamilia): BucketFamilia => {
    let bucket = familiasMap.get(cls.familia);
    if (!bucket) {
      bucket = {
        grupo: cls.grupo,
        linha: cls.linha,
        sublinha: cls.sublinha,
        familia: cls.familia,
        totalSkus: 0,
        produtos: new Map(),
      };
      familiasMap.set(cls.familia, bucket);
    }
    return bucket;
  };

  const adicionarProdutoNaFamilia = (
    bucket: BucketFamilia,
    dados: {
      nome: string;
      fornecedor: string;
      buscaCafe?: string | undefined;
      buscaMilhoSoja?: string | undefined;
      culturas?: string[] | undefined;
    },
  ) => {
    const chave = chaveProdutoConsolidado(dados.nome);
    if (!chave) return;
    const existente = bucket.produtos.get(chave);
    if (!existente) {
      bucket.produtos.set(chave, {
        nome: dados.nome,
        fornecedor: dados.fornecedor,
        ...(dados.buscaCafe ? { buscaCafe: dados.buscaCafe } : {}),
        ...(dados.buscaMilhoSoja ? { buscaMilhoSoja: dados.buscaMilhoSoja } : {}),
        culturas: new Set(dados.culturas || []),
      });
      return;
    }
    if (!existente.fornecedor && dados.fornecedor) existente.fornecedor = dados.fornecedor;
    if (!existente.buscaCafe && dados.buscaCafe) existente.buscaCafe = dados.buscaCafe;
    if (!existente.buscaMilhoSoja && dados.buscaMilhoSoja)
      existente.buscaMilhoSoja = dados.buscaMilhoSoja;
    for (const c of dados.culturas || []) existente.culturas.add(c);
  };

  for (const entrada of brutos) {
    const cls = entrada.classificacao!;
    const bucket = garantirFamilia(cls);
    bucket.totalSkus += 1;

    const nomeCafe = skuCafeNome.get(entrada);
    const nomeMs = skuMsNome.get(entrada);
    const nomeExibicao = nomeCafe || nomeMs || limparNomeProdutoExibicao(entrada.descricao, cls.grupo);

    adicionarProdutoNaFamilia(bucket, {
      nome: nomeExibicao,
      fornecedor: limparFornecedorExibicao(entrada.fornecedor),
      buscaCafe: nomeCafe,
      buscaMilhoSoja: nomeMs,
      culturas: entrada.culturas,
    });
  }

  // Inclui também produtos do Programa de Uso Geral classificados por equivalência
  if (programa) {
    for (const p of programa.cafe) {
      if (!p.familia) continue;
      const cls = parsearFamiliaPonto(p.familia);
      if (!cls) continue;
      const bucket = garantirFamilia(cls);
      adicionarProdutoNaFamilia(bucket, {
        nome: p.produto,
        fornecedor: limparFornecedorExibicao(p.fornecedor || ""),
        buscaCafe: p.produto,
        culturas: ["Café"],
      });
    }
    for (const p of programa.milhoSoja) {
      if (!p.familia) continue;
      const cls = parsearFamiliaPonto(p.familia);
      if (!cls) continue;
      const bucket = garantirFamilia(cls);
      adicionarProdutoNaFamilia(bucket, {
        nome: p.produto,
        fornecedor: limparFornecedorExibicao(p.fornecedor || ""),
        buscaMilhoSoja: p.produto,
        culturas: p.cultura ? [p.cultura] : undefined,
      });
    }
  }

  const cmp = (a: string, b: string) => a.localeCompare(b, "pt-BR");
  const gruposSet = new Set<string>();
  const linhasSet = new Set<string>();

  const familias: FamiliaComercialConsolidada[] = Array.from(familiasMap.values())
    .map((bucket) => {
      gruposSet.add(bucket.grupo);
      linhasSet.add(`${bucket.grupo}|${bucket.linha}`);

      const produtos: ProdutoFamiliaComercial[] = Array.from(bucket.produtos.values())
        .map((p) => {
          const culturas = Array.from(p.culturas).sort(cmp);
          return {
            nome: p.nome,
            ...(p.fornecedor ? { fornecedor: p.fornecedor } : {}),
            ...(p.buscaCafe ? { buscaCafe: p.buscaCafe } : {}),
            ...(p.buscaMilhoSoja ? { buscaMilhoSoja: p.buscaMilhoSoja } : {}),
            ...(culturas.length > 0 ? { culturas } : {}),
          };
        })
        .sort((a, b) => cmp(a.nome, b.nome));

      return {
        grupo: bucket.grupo,
        linha: bucket.linha,
        sublinha: bucket.sublinha,
        familia: bucket.familia,
        totalSkus: bucket.totalSkus,
        qtdCafe: produtos.filter((p) => Boolean(p.buscaCafe)).length,
        qtdMilhoSoja: produtos.filter((p) => Boolean(p.buscaMilhoSoja)).length,
        produtos,
      };
    })
    .sort((a, b) => cmp(a.familia, b.familia));

  const totalProdutos = familias.reduce((acc, f) => acc + f.produtos.length, 0);

  const catalogo: CatalogoFamiliasComerciais = {
    arquivoFonte: metadados?.arquivoFonte || "Família Comercial Insumos.xlsx",
    hashFonte: metadados?.hashFonte || "",
    ...(metadados?.atualizadoEm ? { atualizadoEm: metadados.atualizadoEm } : {}),
    totalItens: brutos.length,
    totalProdutos,
    totalGrupos: gruposSet.size,
    totalLinhas: linhasSet.size,
    totalFamilias: familias.length,
    grupos: Array.from(gruposSet).sort(cmp),
    familias,
  };

  return { catalogo, mapaComplementar };
}
