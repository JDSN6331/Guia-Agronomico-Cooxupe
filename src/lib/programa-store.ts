import raw2026 from "@/data/programa2026.json";
import historicoOficialRaw from "@/data/historico-versoes.json";
import { programaSchema } from "./programa-schema";

export type ProdutoCafe = {
  id: string;
  produto: string;
  ingrediente?: string | undefined;
  fornecedor?: string | undefined;
  grupo?: string | undefined;
  linha?: string | undefined;
  sublinha?: string | undefined;
  familia?: string | undefined;
  categoriaOriginal?: string | undefined;
  dosagens: Record<string, string>;
  unidadeFormacao?: string | undefined;
  unidadeProducao?: string | undefined;
  instrucoes?: string | undefined;
  funcao?: string | undefined;
  carencia?: string | undefined;
};

export type ProdutoMilhoSoja = {
  id: string;
  produto: string;
  fornecedor?: string | undefined;
  grupo?: string | undefined;
  linha?: string | undefined;
  sublinha?: string | undefined;
  familia?: string | undefined;
  categoriaOriginal?: string | undefined;
  cultura?: string | undefined;
  dosagem?: string | undefined;
  instrucoes?: string | undefined;
  funcao?: string | undefined;
  composicao?: string | undefined;
  carencia?: string | undefined;
};

export type Nutriente = { nutriente: string; produtos: string[] };

export type JanelaCalendario = {
  id: string;
  janela: string;
  descricao: string;
  nota?: string | undefined;
  categorias: { categoria: string; produtos: string[] }[];
};

export type VersaoPlanilha = {
  id: string;
  nomeArquivo: string;
  versao: string;
  dataEnvio: string;
  enviadoPor: string;
  totalCafe: number;
  totalMilhoSoja: number;
  totalFamilias?: number | undefined;
  resumo?: string | undefined;
};

export type ProgramaData = {
  arquivoFonte?: string | undefined;
  hashFonte?: string | undefined;
  versaoBase?: string | undefined;
  versao?: string | undefined;
  atualizadoEm?: string | undefined;
  cafe: ProdutoCafe[];
  milhoSoja: ProdutoMilhoSoja[];
  nutrientes: Nutriente[];
  calendarioAdulto: JanelaCalendario[];
  calendarioFormacao: JanelaCalendario[];
  historicoVersoes?: VersaoPlanilha[];
};

const STORAGE_KEY = "guia_agronomico_programa_data";
const HISTORICO_KEY = "guia_agronomico_historico_versoes";
const oficial = raw2026 as ProgramaData;
const HISTORICO_OFICIAL = historicoOficialRaw as VersaoPlanilha[];
let ultimoSalvo: string | null | undefined;
let ultimoPrograma: ProgramaData = oficial;

export function obterProgramaOficial(): ProgramaData {
  return oficial;
}

export function obterProgramaAtual(): ProgramaData {
  if (typeof window === "undefined") return oficial;
  try {
    const salvo = localStorage.getItem(STORAGE_KEY);
    if (salvo === ultimoSalvo) return ultimoPrograma;
    ultimoSalvo = salvo;
    ultimoPrograma = oficial;
    if (salvo) {
      const parsed = programaSchema.safeParse(JSON.parse(salvo));
      // Uma publicação da base oficial invalida sobreposições da versão anterior.
      // O conteúdo antigo permanece no armazenamento, sem ser apagado.
      if (parsed.success && parsed.data.versaoBase === oficial.hashFonte) {
        ultimoPrograma = parsed.data;
      }
    }
    return ultimoPrograma;
  } catch (err) {
    console.warn("[Programa Store] Erro ao ler base local:", err);
    return oficial;
  }
}

export function salvarProgramaAtual(
  novoPrograma: ProgramaData,
  nomeArquivo = "Programa de Uso Geral.xlsx",
  usuario = "Administrador",
) {
  const validado = programaSchema.parse(novoPrograma);
  if (typeof window === "undefined") throw new Error("A importação deve ser feita no navegador.");
  const salvo = { ...validado, versaoBase: oficial.hashFonte };
  const locaisAtuais = obterHistoricoVersoes().filter(
    (h) => !String(h.id).startsWith("versao-oficial-"),
  );
  const totalFamilias = new Set(
    [
      ...validado.cafe.map((p) => p.familia),
      ...validado.milhoSoja.map((p) => p.familia),
    ].filter(Boolean),
  ).size;
  const novaVersao: VersaoPlanilha = {
    id: "versao-" + Date.now(),
    nomeArquivo,
    versao: validado.versao || "Importação local",
    dataEnvio: new Date().toISOString(),
    enviadoPor: usuario,
    totalCafe: validado.cafe.length,
    totalMilhoSoja: validado.milhoSoja.length,
    ...(totalFamilias > 0 ? { totalFamilias } : {}),
    resumo: "Importação manual realizada pelo navegador (aplicada localmente neste dispositivo).",
  };
  // Uma falha de persistência deve chegar à tela, sem anunciar sucesso.
  localStorage.setItem(STORAGE_KEY, JSON.stringify(salvo));
  try {
    localStorage.setItem(
      HISTORICO_KEY,
      JSON.stringify([novaVersao, ...locaisAtuais].slice(0, 15)),
    );
  } catch (err) {
    console.warn("[Programa Store] Não foi possível salvar o histórico:", err);
  }
  window.dispatchEvent(new Event("storage_programa_atualizado"));
}

export function obterHistoricoVersoes(): VersaoPlanilha[] {
  if (typeof window !== "undefined") {
    try {
      const list: unknown = JSON.parse(localStorage.getItem(HISTORICO_KEY) || "[]");
      if (Array.isArray(list)) {
        const validos = list.filter(
          (item): item is VersaoPlanilha =>
            item &&
            typeof item === "object" &&
            typeof item.nomeArquivo === "string" &&
            typeof item.dataEnvio === "string" &&
            typeof item.versao === "string" &&
            !String(item.id).startsWith("versao-oficial-"),
        );
        return [...validos, ...HISTORICO_OFICIAL];
      }
    } catch (err) {
      console.warn("[Programa Store] Erro ao ler histórico:", err);
    }
  }
  return HISTORICO_OFICIAL;
}

export function restaurarProgramaPadrao() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(HISTORICO_KEY);
    window.dispatchEvent(new Event("storage_programa_atualizado"));
  }
}
