export type ClassificacaoFamilia = {
  grupo: string;
  linha: string;
  sublinha: string;
  familia: string;
};

export function limparTextoPlanilha(value: unknown): string {
  return String(value ?? "")
    .replace(/_x000[0-9a-fA-F]_/g, " ")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, " ")
    .replace(/\u00A0/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .trim();
}

export function normalizarTextoFamilia(value: string): string {
  return limparTextoPlanilha(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const GRUPO_CANONICO: Record<string, string> = {
  sais: "Sais",
  "condicionador de solo": "Condicionador de Solo",
  "condicionador de solo - mp": "Condicionador de Solo - MP",
  adjuvantes: "Adjuvante",
};

const LINHA_CANONICA: Record<string, string> = {
  "biologicos|inoculante": "Inoculantes",
  "defensivos|inseticida": "Inseticidas",
  "defensivos|herbicida": "Herbicidas",
  "defensivos|fungicida": "Fungicidas",
  "fertilizante foliar|bioestimulante": "Bioestimulantes",
  "fertilizante solo|manganes": "Manganês",
  "microorganismos|inoculante": "Inoculantes",
};

const SUBLINHA_CANONICA: Record<string, string> = {
  padr: "Padrão",
  calcitico: "Calcítico",
  dolomitico: "Dolomítico",
  "formulados biestimulante foliar": "Formulados Bioestimulante Foliar",
  "oleo vegetal": "Óleo Vegetal",
  "oleo mineral": "Óleo Mineral",
  "ferrugem cafe": "Ferrugem Café",
  "ferrugem tardia cafe": "Ferrugem Tardia Café",
  "maturador cafe": "Maturador Café",
  "plantio cafe": "Plantio Café",
  "folha larga soja": "Folha Larga Soja",
  "pre-emergente cafe": "Pré-emergente Café",
  "pre-emergente cafe adulto": "Pré-emergente Café Adulto",
  "pre-emergente cafe novo": "Pré-emergente Café Novo",
  "pre-emergente milho": "Pré-emergente Milho",
  "pre-emergente soja": "Pré-emergente Soja",
  "ureia convencional": "Ureia Convencional",
  "fora de linha": "Fora de Linha",
  "adjuvante - mees": "Basf",
  "adjuvante - aureo": "Bayer",
  "adjuvante - naft": "Vittia",
};

export function canonizarTriplaFamilia(
  grupoRaw: string,
  linhaRaw: string,
  sublinhaRaw: string,
): ClassificacaoFamilia {
  let grupo = limparTextoPlanilha(grupoRaw);
  let linha = limparTextoPlanilha(linhaRaw);
  let sublinha = limparTextoPlanilha(sublinhaRaw);

  const gNorm = normalizarTextoFamilia(grupo);
  if (gNorm in GRUPO_CANONICO) {
    if (gNorm === "adjuvantes" && normalizarTextoFamilia(linha) === "adjuvante") {
      linha = "Adjuvantes";
    }
    grupo = GRUPO_CANONICO[gNorm]!;
  }

  const lKey = `${normalizarTextoFamilia(grupo)}|${normalizarTextoFamilia(linha)}`;
  if (lKey in LINHA_CANONICA) {
    linha = LINHA_CANONICA[lKey]!;
  }

  const sNorm = normalizarTextoFamilia(sublinha);
  if (sNorm in SUBLINHA_CANONICA) {
    sublinha = SUBLINHA_CANONICA[sNorm]!;
  }

  if (!linha) linha = grupo || "Geral";
  if (!sublinha) sublinha = linha || grupo || "Padrão";

  return {
    grupo,
    linha,
    sublinha,
    familia: `${grupo}.${linha}.${sublinha}`,
  };
}

export function parsearFamiliaPonto(familiaStr: string): ClassificacaoFamilia | null {
  const limpo = limparTextoPlanilha(familiaStr);
  if (!limpo || /^#n\/?a$/i.test(limpo)) return null;
  const partes = limpo.split(".").map((p) => p.trim());
  if (partes.length !== 3 || partes.some((p) => !p)) return null;
  return canonizarTriplaFamilia(partes[0]!, partes[1]!, partes[2]!);
}

function contem(texto: string, ...termos: string[]): boolean {
  return termos.some((t) => texto.includes(t));
}

function extrairNpk(texto: string): [number, number, number] | null {
  const m = texto.match(/\b(\d{2})[-.\s](\d{2})[-.\s](\d{2})\b/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function classificarPorEquivalencia(ctx: {
  catalogo: "cafe" | "ms";
  produto: string;
  categoriaOriginal?: string | undefined;
  funcao?: string | undefined;
  ingrediente?: string | undefined;
  cultura?: string | undefined;
}): ClassificacaoFamilia {
  if (ctx.categoriaOriginal) {
    const direta = parsearFamiliaPonto(ctx.categoriaOriginal);
    if (direta) return direta;
  }

  const cat = normalizarTextoFamilia(ctx.categoriaOriginal || "");
  const prod = normalizarTextoFamilia(ctx.produto || "");
  const func = normalizarTextoFamilia(ctx.funcao || "");
  const ing = normalizarTextoFamilia(ctx.ingrediente || "");
  const cult = normalizarTextoFamilia(ctx.cultura || "");
  const tudo = [cat, prod, func, ing].filter(Boolean).join(" ");

  // 1. Sementes (nunca confundir tratamento de sementes com semente)
  if (
    /^semente\b/.test(cat) ||
    /^semente\b/.test(prod) ||
    (contem(cat, "sementes") && !contem(cat, "tratamento"))
  ) {
    if (contem(tudo, "milho")) return canonizarTriplaFamilia("Sementes", "Cereais", "Milho Cereais");
    if (contem(tudo, "soja")) return canonizarTriplaFamilia("Sementes", "Cereais", "Soja Cereais");
    if (contem(tudo, "feijao")) return canonizarTriplaFamilia("Sementes", "Cereais", "Feijão Cereais");
    return canonizarTriplaFamilia("Sementes", "Cereais", "Padrão");
  }

  // 2. Biológicos / Microbiológicos / Inoculantes
  const ehBiologico = contem(
    tudo,
    "biolog",
    "microbiolog",
    "inoculante",
    "trichoderma",
    "bacillus",
    "beauveria",
    "boveria",
    "metarhizium",
    "metarrizium",
    "isaria",
    "pochonia",
    "paecilomyces",
    "pseudomonas",
    "azospirillum",
    "bradyrhizobium",
    "biofungicida",
    "bioinseticida",
    "bionematicida",
  );
  if (ehBiologico) {
    if (contem(tudo, "inoculante", "azospirillum", "bradyrhizobium", "fbn")) {
      if (contem(tudo, "azospirillum") || (cult === "milho" && !contem(cult, "soja"))) {
        return canonizarTriplaFamilia("Biológicos", "Inoculantes", "Milho");
      }
      return canonizarTriplaFamilia("Biológicos", "Inoculantes", "Cereais");
    }
    if (contem(tudo, "extrator de fosforo", "disponibilizador de nutrientes", "solubilizador")) {
      return canonizarTriplaFamilia("Biológicos", "Biológico", "Extrator de Fósforo");
    }
    if (contem(cat, "nematicida", "bionematicida") || contem(tudo, "nematoide", "pochonia", "paecilomyces")) {
      if (contem(tudo, "tratamento de sementes", "tratamento sementes", " ts")) {
        return canonizarTriplaFamilia("Biológicos", "Biológico Nematicida", "Tratamento de Sementes");
      }
      return canonizarTriplaFamilia("Biológicos", "Nematicida", "Nematoides");
    }
    if (contem(tudo, "trichoderma")) {
      return canonizarTriplaFamilia("Biológicos", "Fungicidas", "Trichoderma");
    }
    if (
      contem(cat, "inseticida", "bioinseticida") ||
      contem(tudo, "boveria", "beauveria", "metarhizium", "metarrizium", "isaria", "pseudomonas", "bicho mineiro", "broca")
    ) {
      if (contem(tudo, "boveria", "beauveria")) return canonizarTriplaFamilia("Biológicos", "Inseticidas", "Bovéria");
      if (contem(tudo, "metarhizium", "metarrizium")) return canonizarTriplaFamilia("Biológicos", "Inseticidas", "Metarrizium");
      if (contem(tudo, "isaria")) return canonizarTriplaFamilia("Biológicos", "Inseticidas", "Isaria");
      if (contem(tudo, "pseudomonas")) return canonizarTriplaFamilia("Biológicos", "Inseticidas", "Pseudomonas");
      if (contem(tudo, "thuringiensis")) return canonizarTriplaFamilia("Biológicos", "Inseticidas", "BT");
      return canonizarTriplaFamilia("Biológicos", "Inseticidas", "Bicho Mineiro");
    }
    return canonizarTriplaFamilia("Biológicos", "Fungicidas", "Folha");
  }

  // 3. Limpeza de tanque e Adjuvantes
  if (contem(cat, "limpeza de tanque", "limpador de tanque") || contem(prod, "oxiclean")) {
    return canonizarTriplaFamilia(
      "Adjuvante",
      "Limpeza de tanque e linha de irrigação",
      "Limpeza de tanque e linha de irrigação",
    );
  }
  if (
    contem(cat, "adjuvante", "redutor de ph", "detector de ph", "condicionador de calda", "compatibilizante de calda", "espalhante") ||
    cat === "oleo"
  ) {
    if (contem(tudo, "redutor de ph", "detector de ph")) {
      return canonizarTriplaFamilia("Adjuvante", "Adjuvantes", "Redutor de pH");
    }
    if (contem(tudo, "condicionador de calda", "compatibilizante de calda")) {
      return canonizarTriplaFamilia("Adjuvante", "Adjuvantes", "Condicionador de calda");
    }
    if (contem(tudo, "oleo mineral")) {
      return canonizarTriplaFamilia("Adjuvante", "Adjuvantes", "Óleo Mineral");
    }
    if (contem(tudo, "oleo vegetal") || cat === "oleo") {
      return canonizarTriplaFamilia("Adjuvante", "Adjuvantes", "Óleo Vegetal");
    }
    return canonizarTriplaFamilia("Adjuvante", "Adjuvantes", "Multifuncional");
  }

  // 4. Condicionadores e Corretivos de Solo
  if (contem(tudo, "acido humico", "acidos humicos", "fulvico")) {
    return canonizarTriplaFamilia("Condicionador de Solo", "Bioestimulantes", "Ácido Húmico e Fúlvico");
  }
  if (contem(cat, "eficiencia uso da agua") || (contem(tudo, "eficiencia") && contem(tudo, "agua"))) {
    return canonizarTriplaFamilia("Condicionador de Solo", "Bioestimulantes", "Eficiência uso da água");
  }
  if (cat === "gel" || contem(tudo, "hidrogel", "polimero de hidratacao")) {
    if (contem(tudo, "irrigacao")) {
      return canonizarTriplaFamilia("Condicionador de Solo", "Gel", "Irrigação");
    }
    return canonizarTriplaFamilia("Condicionador de Solo", "Gel", "Plantio");
  }
  if (contem(cat, "composto organico") || contem(tudo, "composto organico")) {
    return canonizarTriplaFamilia("Condicionador de Solo", "Orgânico", "Composto Orgânico");
  }
  if (contem(cat, "condicionador de solo", "ativador microbiologico") || cat === "solo") {
    return canonizarTriplaFamilia(
      "Condicionador de Solo",
      "Bioestimulantes",
      ctx.catalogo === "ms" ? "Solo Cereais" : "Solo",
    );
  }
  if (contem(cat, "corretivo", "calcario")) {
    return canonizarTriplaFamilia("Corretivo Solo", "Calcário", "Dolomítico");
  }
  if (contem(cat, "gesso")) {
    return canonizarTriplaFamilia("Corretivo Solo", "Gesso", "Gesso");
  }
  if (contem(cat, "silicato") || contem(prod, "serpentinito", "ekosil")) {
    return canonizarTriplaFamilia("Corretivo Solo", "Silicato", "Silicato de Cálcio e Magnésio");
  }

  // 5. Fertilizantes de Solo
  const npk = extrairNpk(prod);
  const ehFertSolo =
    contem(
      cat,
      "fertilizante solo",
      "fertilizante de solo",
      "npk para aplicacao em semeadura",
      "liberacao gradual",
      "fosfatado",
      "magnesio solo",
      "magnesio e boro solo",
      "boro solo",
      "boro e zinco solo",
      "potassio solo",
      "remineralizador",
      "micronutrientes via solo",
      "micronutriente de solo",
    ) ||
    npk !== null ||
    contem(
      prod,
      "polysulphate",
      "kcl",
      "ureia",
      "sulfammo",
      "top phos",
      "basiduo",
      "yarabasa",
      "yarabela",
      "yaramila",
      "ciclus",
      "agroblen",
      "osmocote",
      "yookarin",
      "eleva",
      "potasil",
      "kpfertil",
      "ativis",
    );

  if (ehFertSolo) {
    if (contem(cat, "enxofre") || contem(prod, "ativis")) {
      return canonizarTriplaFamilia("Fertilizante Solo", "Enxofre", "Macronutriente");
    }
    if (contem(cat, "magnesio solo", "magnesio e boro solo")) {
      return canonizarTriplaFamilia("Fertilizante Solo", "Magnésio", "Macronutriente");
    }
    if (contem(cat, "boro solo", "boro e zinco solo")) {
      return canonizarTriplaFamilia("Fertilizante Solo", "Boro", "Micronutriente");
    }
    if (contem(cat, "micronutrientes via solo", "micronutriente de solo") || prod === "br 10") {
      return canonizarTriplaFamilia("Fertilizante Solo", "Zinco", "Micronutriente");
    }
    if (
      contem(cat, "potassio solo", "remineralizador") ||
      contem(prod, "polysulphate", "kcl", "potasil", "kpfertil", "00-00-60", "00.00.60", "00-00-40", "00-00-35")
    ) {
      if (contem(cat, "remineralizador") || contem(prod, "kpfertil", "potasil")) {
        return canonizarTriplaFamilia("Fertilizante Solo", "Potássio", "Remineralizador");
      }
      return canonizarTriplaFamilia("Fertilizante Solo", "Potássio", "Macronutriente");
    }
    if (
      contem(cat, "semeadura", "fosfatado") ||
      contem(prod, "top phos", "basiduo", "np plus", "yarabasa", "yookarin", "eleva") ||
      (npk && npk[1] >= 20)
    ) {
      if (npk && ((npk[0] === 10 && npk[1] === 46) || (npk[0] === 11 && npk[1] === 52) || (npk[0] === 9 && npk[1] === 47))) {
        return canonizarTriplaFamilia("Fertilizante Solo", "Fósforo", "MAP");
      }
      return canonizarTriplaFamilia("Fertilizante Solo", "Fósforo", "Fórmula Plantio");
    }
    if (npk && npk[0] === 16 && npk[1] === 16 && npk[2] === 16) {
      return canonizarTriplaFamilia("Fertilizante Solo", "16-16-16", "Nitrato");
    }

    const subSolo = contem(prod, "ciclus", "agroblen", "osmocote") || contem(cat, "liberacao gradual")
      ? "Liberação Controlada"
      : contem(prod, "excellen", "sulfammo")
        ? "Ureia Protegida"
        : contem(prod, "yarabela")
          ? "Nitrato de Cálcio"
          : "Ureia Convencional";

    if (contem(prod, "ureia", "sulfammo", "yarabela") || (npk && npk[1] === 0 && npk[2] === 0)) {
      return canonizarTriplaFamilia("Fertilizante Solo", "Nitrogenado", subSolo);
    }
    if (npk && npk[1] === 0) {
      const linhaNpk = npk[0] >= 24 ? "30-00-20" : "20-00-20";
      return canonizarTriplaFamilia("Fertilizante Solo", linhaNpk, subSolo);
    }
    return canonizarTriplaFamilia("Fertilizante Solo", "20-05-20", subSolo);
  }

  // 6. Defensivos Químicos
  if (contem(cat, "fungicida / inseticida", "fungicida inseticida")) {
    return canonizarTriplaFamilia("Defensivos", "Fungicida e Inseticida", "Café Solo");
  }
  if (contem(cat, "acaricida")) {
    if (contem(tudo, "abamectina")) {
      return canonizarTriplaFamilia("Defensivos", "Acaricidas", "Abamectina");
    }
    return canonizarTriplaFamilia("Defensivos", "Acaricidas", "Acaricida");
  }
  if (contem(cat, "bactericida")) {
    return canonizarTriplaFamilia("Defensivos", "Bactericida", "Bactericida");
  }
  if (contem(cat, "nematicida") || contem(prod, "verango")) {
    return canonizarTriplaFamilia("Defensivos", "Nematicida", "Nematoides");
  }
  if (contem(cat, "regulador de crescimento", "maturador", "inibidor de etileno") || contem(prod, "ethrel", "etherel")) {
    if (ctx.catalogo === "cafe" || contem(tudo, "etefom", "etileno", "ethrel", "etherel")) {
      return canonizarTriplaFamilia("Defensivos", "Regulador de Crescimento", "Maturador Café");
    }
    return canonizarTriplaFamilia("Defensivos", "Regulador de Crescimento", "Padrão");
  }
  if (contem(cat, "herbicida", "glifosato", "glufosinato")) {
    if (contem(tudo, "glifosato", "glicina substituida")) {
      return canonizarTriplaFamilia("Defensivos", "Herbicidas", "Glifosato");
    }
    if (contem(tudo, "glufosinato", "homoalanina")) {
      return canonizarTriplaFamilia("Defensivos", "Herbicidas", "Glufosinato");
    }
    if (contem(tudo, "2,4-d", "2 4 d", "dma")) {
      return canonizarTriplaFamilia("Defensivos", "Herbicidas", "2,4-D");
    }
    if (contem(tudo, "folha estreita", "ariloxifenoxipropionico", "ciclohexanodiona", "cletodim", "clethodim", "haloxifope")) {
      return canonizarTriplaFamilia("Defensivos", "Herbicidas", "Folha Estreita");
    }
    if (contem(tudo, "pre-emergente", "pre emergente", "triazinona")) {
      return canonizarTriplaFamilia(
        "Defensivos",
        "Herbicidas",
        ctx.catalogo === "cafe" ? "Pré-emergente Café Adulto" : "Pré-emergente Soja",
      );
    }
    if (contem(tudo, "dessecacao")) {
      return canonizarTriplaFamilia("Defensivos", "Herbicidas", "Dessecação Soja");
    }
    if (ctx.catalogo === "ms") {
      if (cult === "milho") return canonizarTriplaFamilia("Defensivos", "Herbicidas", "Folha Larga Milho");
      if (cult === "soja") return canonizarTriplaFamilia("Defensivos", "Herbicidas", "Folha Larga Soja");
    }
    return canonizarTriplaFamilia("Defensivos", "Herbicidas", "Folha Larga");
  }
  if (contem(cat, "fungicida", "mancozebe")) {
    if (contem(cat, "fungicida ts") || contem(cat, "tratamento de sementes")) {
      return canonizarTriplaFamilia("Defensivos", "Fungicidas", "Tratamento Sementes");
    }
    if (contem(cat, "mancozebe")) {
      return canonizarTriplaFamilia("Defensivos", "Fungicidas", "Mancozebe");
    }
    if (contem(cat, "clorotalonil")) {
      return canonizarTriplaFamilia("Defensivos", "Fungicidas", "Clorotalonil");
    }
    if (contem(cat, "fungicida + cobre")) {
      return canonizarTriplaFamilia("Defensivos", "Fungicidas", "Cobre");
    }
    if (ctx.catalogo === "cafe") {
      if (contem(tudo, "florada")) return canonizarTriplaFamilia("Defensivos", "Fungicidas", "Florada Café");
      if (contem(cat, "solo")) return canonizarTriplaFamilia("Defensivos", "Fungicidas", "Café Solo");
      return canonizarTriplaFamilia("Defensivos", "Fungicidas", "Ferrugem Café");
    }
    if (contem(tudo, "mofo branco")) {
      return canonizarTriplaFamilia("Defensivos", "Fungicidas", "Mofo Branco");
    }
    return canonizarTriplaFamilia("Defensivos", "Fungicidas", "Milho/Soja");
  }
  if (contem(cat, "inseticida", "nseticida", "neonicotinoide", "piretroide")) {
    if (contem(cat, "inseticida ts") || contem(cat, "tratamento de sementes")) {
      return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Tratamento Sementes");
    }
    if (ctx.catalogo === "cafe" && contem(cat, "solo")) {
      return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Café Solo");
    }
    if (contem(tudo, "clorpirifos")) {
      return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Clorpirifós");
    }
    if (contem(tudo, "acefato")) {
      return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Acefato");
    }
    if (contem(tudo, "fisiologico", "benzoilureia", "sintese de quitina")) {
      return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Fisiológico");
    }
    if (contem(tudo, "formicida")) {
      return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Formicida");
    }
    if (ctx.catalogo === "cafe") {
      if (contem(cat, "broca") || (contem(func, "broca") && !contem(func, "bicho"))) {
        return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Broca");
      }
      return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Bicho Mineiro");
    }
    if (contem(tudo, "cigarrinha")) {
      return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Cigarrinha Milho");
    }
    if (contem(tudo, "mosca branca")) {
      return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Mosca Branca Soja");
    }
    return canonizarTriplaFamilia("Defensivos", "Inseticidas", "Milho/Soja");
  }

  // 7. Fertilizantes Foliares e Bioestimulantes
  if (contem(cat, "indutor de resistencia", "indutor resistencia")) {
    return canonizarTriplaFamilia("Fertilizante Foliar", "Indutor de Resistência", "Indutor de Resistência");
  }
  if (contem(cat, "aminoacido")) {
    return canonizarTriplaFamilia("Fertilizante Foliar", "Bioestimulantes", "Aminoácido");
  }
  if (
    contem(cat, "bioestimulante", "bioestimulate", "biorregulador", "regulador hormonal", "fisioativador", "biossolucoes")
  ) {
    if (contem(cat, "ts") || contem(tudo, "tratamento de sementes")) {
      return canonizarTriplaFamilia("Fertilizante Foliar", "Bioestimulantes", "Tratamento Sementes");
    }
    return canonizarTriplaFamilia("Fertilizante Foliar", "Bioestimulantes", "Extrato de Algas / Hormônios");
  }

  if (cat === "boro") return canonizarTriplaFamilia("Fertilizante Foliar", "Boro", "Micronutriente");
  if (cat === "cobre") return canonizarTriplaFamilia("Fertilizante Foliar", "Cobre", "Micronutriente");
  if (cat === "zinco") return canonizarTriplaFamilia("Fertilizante Foliar", "Zinco", "Micronutriente");
  if (cat === "manganes") return canonizarTriplaFamilia("Fertilizante Foliar", "Manganês", "Micronutriente");
  if (cat === "ferro") return canonizarTriplaFamilia("Fertilizante Foliar", "Ferro", "Micronutriente");
  if (cat === "molibdenio") return canonizarTriplaFamilia("Fertilizante Foliar", "Molibdênio", "Micronutriente");
  if (cat === "calcio") return canonizarTriplaFamilia("Fertilizante Foliar", "Cálcio", "Macronutriente");
  if (cat === "magnesio") return canonizarTriplaFamilia("Fertilizante Foliar", "Magnésio", "Macronutriente");
  if (cat === "enxofre") return canonizarTriplaFamilia("Fertilizante Foliar", "Enxofre", "Macronutriente");
  if (contem(cat, "fosforo", "polifosfato", "poliphosfato")) {
    return canonizarTriplaFamilia("Fertilizante Foliar", "Fósforo", "Macronutriente");
  }
  if (contem(cat, "nitrogenio", "complexador de ureia")) {
    return canonizarTriplaFamilia("Fertilizante Foliar", "Nitrogênio", "Macronutriente");
  }
  if (contem(cat, "potassio", "granacao", "enchimento de graos", "biofortificacao")) {
    return canonizarTriplaFamilia("Fertilizante Foliar", "Granação", "Macronutriente");
  }
  if (contem(cat, "cobalto", "como")) {
    return canonizarTriplaFamilia("Fertilizante Foliar", "Mix Nutrientes", "Cobalto e Molibdênio");
  }
  if (cat === "cab" || contem(cat, "calcio e boro")) {
    return canonizarTriplaFamilia("Fertilizante Foliar", "Mix Nutrientes", "Florada");
  }
  if (contem(cat, "mistura de sais")) {
    return canonizarTriplaFamilia("Fertilizante Foliar", "Mix Nutrientes", "Sais");
  }

  return canonizarTriplaFamilia(
    "Fertilizante Foliar",
    "Mix Nutrientes",
    ctx.catalogo === "ms" ? "Cereais" : "Fluido",
  );
}
