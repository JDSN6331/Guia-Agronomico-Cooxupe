import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, FolderTree, Layers, Package, Search, Tag, X } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { AcoesFichaProduto, Campo, Carencia } from "@/components/catalogo";
import { FlaticonCoffee, FlaticonCornSoy } from "@/components/flaticon-icons";
import catalogoFamiliasJson from "@/data/familias-comerciais.json";
import { normalizar, unicos } from "@/data/programa";
import type { ProdutoCafe, ProdutoMilhoSoja } from "@/data/programa";
import type {
  CatalogoFamiliasComerciais,
  ItemComercial,
  SublinhaComercial,
} from "@/lib/familias-import";
import { usePrograma } from "@/lib/use-programa";

export const Route = createFileRoute("/_authenticated/familia-produtos")({
  head: () => ({
    meta: [
      { title: "Família de Produtos | AgroBase" },
      {
        name: "description",
        content:
          "Navegue pelos produtos organizados pela hierarquia comercial oficial (Grupo, Linha e Sublinha) e suas fichas agronômicas.",
      },
    ],
  }),
  component: PaginaFamiliasProdutos,
});

const ESTAGIOS_CAFE = [
  "Viveiro",
  "Plantio",
  "1 ano / Recepa",
  "Em Produção",
  "Esqueletado / Decotado",
] as const;

const TAMANHO_PAGINA_ITENS = 50;

type SublinhaView = SublinhaComercial & {
  itensFiltrados: ItemComercial[];
  cafeProdutos: ProdutoCafe[];
  milhoProdutos: ProdutoMilhoSoja[];
};

type LinhaView = {
  linha: string;
  sublinhas: SublinhaView[];
  totalItens: number;
  totalFichas: number;
};

type GrupoView = {
  grupo: string;
  linhas: LinhaView[];
  totalFamilias: number;
  totalItens: number;
  totalFichas: number;
};

function casaTermo(alvo: string, palavras: string[]): boolean {
  if (palavras.length === 0) return true;
  return palavras.every((p) => alvo.includes(p));
}

function itemTemCultura(item: ItemComercial, culturaFiltro: string): boolean {
  if (culturaFiltro === "todos") return true;
  const alvo = normalizar(culturaFiltro);
  return item.culturas.some((c) => normalizar(c.cultura) === alvo);
}

function produtoMsTemCultura(p: ProdutoMilhoSoja, culturaFiltro: string): boolean {
  if (culturaFiltro === "todos") return true;
  const alvo = normalizar(culturaFiltro);
  return normalizar(p.cultura || "").includes(alvo);
}

function PaginaFamiliasProdutos() {
  const programa = usePrograma();
  const catalogoFamilias = catalogoFamiliasJson as CatalogoFamiliasComerciais;

  const [termo, setTermo] = useState("");
  const [grupoFiltro, setGrupoFiltro] = useState("todos");
  const [culturaFiltro, setCulturaFiltro] = useState("todos");
  const [exibicaoFiltro, setExibicaoFiltro] = useState<"todos" | "com_ficha">("todos");

  const mapasPrograma = useMemo(() => {
    const cafePorId = new Map<string, ProdutoCafe>();
    const cafePorFamilia = new Map<string, ProdutoCafe[]>();
    for (const p of (programa.cafe || []) as ProdutoCafe[]) {
      cafePorId.set(p.id, p);
      if (p.familia) {
        const arr = cafePorFamilia.get(p.familia);
        if (arr) arr.push(p);
        else cafePorFamilia.set(p.familia, [p]);
      }
    }

    const msPorId = new Map<string, ProdutoMilhoSoja>();
    const msPorFamilia = new Map<string, ProdutoMilhoSoja[]>();
    for (const p of (programa.milhoSoja || []) as ProdutoMilhoSoja[]) {
      msPorId.set(p.id, p);
      if (p.familia) {
        const arr = msPorFamilia.get(p.familia);
        if (arr) arr.push(p);
        else msPorFamilia.set(p.familia, [p]);
      }
    }

    return { cafePorId, cafePorFamilia, msPorId, msPorFamilia };
  }, [programa]);

  const opcoesGrupos = useMemo(
    () => catalogoFamilias.grupos.map((g) => g.grupo),
    [catalogoFamilias],
  );

  const opcoesCulturas = useMemo(() => {
    const lista: string[] = [];
    for (const g of catalogoFamilias.grupos) {
      for (const l of g.linhas) {
        for (const s of l.sublinhas) {
          for (const item of s.itens) {
            for (const c of item.culturas) {
              if (c.cultura) lista.push(c.cultura);
            }
          }
        }
      }
    }
    return unicos(lista);
  }, [catalogoFamilias]);

  const gruposFiltrados = useMemo<GrupoView[]>(() => {
    const palavras = normalizar(termo).split(/\s+/).filter(Boolean);
    const temBusca = palavras.length > 0;
    const culturaNorm = normalizar(culturaFiltro);

    const resultado: GrupoView[] = [];

    for (const g of catalogoFamilias.grupos) {
      if (grupoFiltro !== "todos" && g.grupo !== grupoFiltro) continue;

      const grupoCasa = temBusca && casaTermo(normalizar(g.grupo), palavras);
      const linhasOut: LinhaView[] = [];

      for (const l of g.linhas) {
        const linhaCasa =
          temBusca && (grupoCasa || casaTermo(normalizar(`${g.grupo} ${l.linha}`), palavras));
        const sublinhasOut: SublinhaView[] = [];

        for (const s of l.sublinhas) {
          const cafeMap = new Map<string, ProdutoCafe>();
          for (const id of s.cafeIds) {
            const p = mapasPrograma.cafePorId.get(id);
            if (p) cafeMap.set(p.id, p);
          }
          for (const p of mapasPrograma.cafePorFamilia.get(s.familia) || []) {
            cafeMap.set(p.id, p);
          }

          const msMap = new Map<string, ProdutoMilhoSoja>();
          for (const id of s.milhoSojaIds) {
            const p = mapasPrograma.msPorId.get(id);
            if (p) msMap.set(p.id, p);
          }
          for (const p of mapasPrograma.msPorFamilia.get(s.familia) || []) {
            msMap.set(p.id, p);
          }

          const todasCafe = Array.from(cafeMap.values());
          const todasMs = Array.from(msMap.values());
          const temAlgumaFicha = todasCafe.length > 0 || todasMs.length > 0;
          if (exibicaoFiltro === "com_ficha" && !temAlgumaFicha) continue;

          const subCasa =
            temBusca &&
            (linhaCasa ||
              casaTermo(normalizar(`${g.grupo} ${l.linha} ${s.sublinha} ${s.familia}`), palavras));

          const itensCultura = s.itens.filter((item) => itemTemCultura(item, culturaFiltro));
          const cafeCultura =
            culturaFiltro === "todos" || culturaNorm === "cafe" ? todasCafe : [];
          const msCultura = todasMs.filter((p) => produtoMsTemCultura(p, culturaFiltro));

          const itensFiltrados =
            !temBusca || subCasa
              ? itensCultura
              : itensCultura.filter((item) =>
                  casaTermo(
                    normalizar(`${item.item} ${item.descricao} ${item.fornecedor} ${s.familia}`),
                    palavras,
                  ),
                );

          const cafeFiltrados =
            !temBusca || subCasa
              ? cafeCultura
              : cafeCultura.filter((p) =>
                  casaTermo(
                    normalizar(`${p.produto} ${p.ingrediente || ""} ${p.fornecedor || ""} ${p.funcao || ""}`),
                    palavras,
                  ),
                );

          const msFiltrados =
            !temBusca || subCasa
              ? msCultura
              : msCultura.filter((p) =>
                  casaTermo(
                    normalizar(`${p.produto} ${p.composicao || ""} ${p.fornecedor || ""} ${p.funcao || ""}`),
                    palavras,
                  ),
                );

          if (
            exibicaoFiltro === "com_ficha" &&
            cafeFiltrados.length === 0 &&
            msFiltrados.length === 0
          ) {
            continue;
          }

          const visivel =
            subCasa ||
            itensFiltrados.length > 0 ||
            cafeFiltrados.length > 0 ||
            msFiltrados.length > 0;

          if (!visivel) continue;

          // Se a busca bateu em uma ficha técnica ou cultura sem filtrar itens comerciais além da cultura,
          // garantimos ao menos os itens da cultura ou os itens vinculados quando não houve match por descrição.
          const itensFinais =
            itensFiltrados.length > 0 || !temBusca
              ? itensFiltrados
              : itensCultura.filter(
                  (it) =>
                    it.cafeIds.some((id) => cafeFiltrados.some((c) => c.id === id)) ||
                    it.milhoSojaIds.some((id) => msFiltrados.some((m) => m.id === id)),
                );

          sublinhasOut.push({
            ...s,
            itensFiltrados: itensFinais,
            cafeProdutos: cafeFiltrados,
            milhoProdutos: msFiltrados,
          });
        }

        if (sublinhasOut.length > 0) {
          linhasOut.push({
            linha: l.linha,
            sublinhas: sublinhasOut,
            totalItens: sublinhasOut.reduce((acc, s) => acc + s.itensFiltrados.length, 0),
            totalFichas: sublinhasOut.reduce(
              (acc, s) => acc + s.cafeProdutos.length + s.milhoProdutos.length,
              0,
            ),
          });
        }
      }

      if (linhasOut.length > 0) {
        resultado.push({
          grupo: g.grupo,
          linhas: linhasOut,
          totalFamilias: linhasOut.reduce((acc, l) => acc + l.sublinhas.length, 0),
          totalItens: linhasOut.reduce((acc, l) => acc + l.totalItens, 0),
          totalFichas: linhasOut.reduce((acc, l) => acc + l.totalFichas, 0),
        });
      }
    }

    return resultado;
  }, [catalogoFamilias, mapasPrograma, termo, grupoFiltro, culturaFiltro, exibicaoFiltro]);

  const totaisVisiveis = useMemo(
    () => ({
      grupos: gruposFiltrados.length,
      familias: gruposFiltrados.reduce((acc, g) => acc + g.totalFamilias, 0),
      itens: gruposFiltrados.reduce((acc, g) => acc + g.totalItens, 0),
    }),
    [gruposFiltrados],
  );

  const filtrosAtivos =
    Boolean(termo.trim()) ||
    grupoFiltro !== "todos" ||
    culturaFiltro !== "todos" ||
    exibicaoFiltro !== "todos";

  function limparFiltros() {
    setTermo("");
    setGrupoFiltro("todos");
    setCulturaFiltro("todos");
    setExibicaoFiltro("todos");
  }

  return (
    <AppShell
      titulo="Família de Produtos"
      descricao="Hierarquia comercial oficial: Grupo → Linha → Sublinha (Família) e vínculo com fichas técnicas"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Painel de Resumo, Busca e Filtros */}
        <div className="panel p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-gold/10 text-gold shrink-0">
                <Layers size={22} />
              </span>
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-foreground">
                  {catalogoFamilias.totalFamilias} Famílias Comerciais · {catalogoFamilias.totalGrupos} Grupos
                </h2>
                <p className="text-xs text-muted-foreground">
                  {catalogoFamilias.totalItens.toLocaleString("pt-BR")} itens comerciais mapeados na
                  planilha oficial · exibindo{" "}
                  <strong className="text-foreground">
                    {totaisVisiveis.familias} famílias
                  </strong>{" "}
                  ({totaisVisiveis.itens.toLocaleString("pt-BR")} itens)
                </p>
              </div>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                placeholder="Buscar grupo, família, item ou código..."
                className="pl-9 h-10 text-xs sm:text-sm rounded-xl"
              />
              {termo && (
                <button
                  type="button"
                  onClick={() => setTermo("")}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 border-t border-border/60 pt-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Grupo Comercial
              </label>
              <Select value={grupoFiltro} onValueChange={setGrupoFiltro}>
                <SelectTrigger className="h-9 text-xs rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="todos">Todos os grupos ({catalogoFamilias.totalGrupos})</SelectItem>
                  {opcoesGrupos.map((g) => (
                    <SelectItem key={g} value={g}>
                      {g}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Cultura
              </label>
              <Select value={culturaFiltro} onValueChange={setCulturaFiltro}>
                <SelectTrigger className="h-9 text-xs rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="todos">Todas as culturas</SelectItem>
                  {opcoesCulturas.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Exibição
              </label>
              <Select
                value={exibicaoFiltro}
                onValueChange={(v) => setExibicaoFiltro(v as "todos" | "com_ficha")}
              >
                <SelectTrigger className="h-9 text-xs rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os itens comerciais</SelectItem>
                  <SelectItem value="com_ficha">Com ficha no Programa de Manejo</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {filtrosAtivos && (
            <div className="flex justify-end">
              <Button size="sm" variant="ghost" onClick={limparFiltros} className="h-7 text-xs">
                <X className="mr-1 size-3.5" /> Limpar filtros
              </Button>
            </div>
          )}
        </div>

        {/* Hierarquia em 3 Níveis: Grupo -> Linha -> Sublinha */}
        {gruposFiltrados.length === 0 ? (
          <div className="panel p-8 text-center space-y-2">
            <p className="font-semibold text-foreground">Nenhuma família ou item encontrado</p>
            <p className="text-xs text-muted-foreground">
              Ajuste os filtros ou tente buscar por outro termo ou código de item.
            </p>
            <Button size="sm" variant="outline" onClick={limparFiltros} className="mt-2 text-xs">
              Limpar busca e filtros
            </Button>
          </div>
        ) : (
          <Accordion type="multiple" className="space-y-3">
            {gruposFiltrados.map((grupo) => (
              <AccordionItem
                key={grupo.grupo}
                value={grupo.grupo}
                className="panel px-2.5 sm:px-4 py-1 border border-border/80 rounded-2xl overflow-hidden"
              >
                <AccordionTrigger className="hover:no-underline py-3">
                  <div className="flex items-center justify-between w-full min-w-0 pr-2 sm:pr-3 text-left gap-2 sm:gap-3">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary shrink-0">
                        <FolderTree className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-sm sm:text-base font-bold text-foreground break-words leading-snug">
                          {grupo.grupo}
                        </h3>
                        <p className="text-[11px] text-muted-foreground break-words leading-snug mt-0.5">
                          {grupo.linhas.length} {grupo.linhas.length === 1 ? "linha" : "linhas"} ·{" "}
                          {grupo.totalFamilias}{" "}
                          {grupo.totalFamilias === 1 ? "família" : "famílias"} ·{" "}
                          {grupo.totalItens.toLocaleString("pt-BR")}{" "}
                          {grupo.totalItens === 1 ? "item" : "itens"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {grupo.totalFichas > 0 && (
                        <Badge
                          variant="outline"
                          className="hidden sm:inline-flex border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 text-[10px] font-semibold"
                        >
                          {grupo.totalFichas} {grupo.totalFichas === 1 ? "ficha" : "fichas"}
                        </Badge>
                      )}
                      <Badge
                        variant="outline"
                        className="border-gold/50 text-gold bg-gold/10 text-[10px] sm:text-xs font-bold"
                      >
                        {grupo.totalItens.toLocaleString("pt-BR")}
                      </Badge>
                    </div>
                  </div>
                </AccordionTrigger>

                <AccordionContent className="pt-1 pb-4">
                  <Accordion type="multiple" className="space-y-2.5 pl-1 sm:pl-3 border-l-2 border-primary/20">
                    {grupo.linhas.map((linha) => (
                      <AccordionItem
                        key={`${grupo.grupo}::${linha.linha}`}
                        value={`${grupo.grupo}::${linha.linha}`}
                        className="rounded-xl border border-border/70 bg-muted/20 px-2.5 sm:px-3.5 overflow-hidden"
                      >
                        <AccordionTrigger className="hover:no-underline py-2.5">
                          <div className="flex items-center justify-between w-full min-w-0 pr-2 text-left gap-2">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className="grid size-7 place-items-center rounded-lg bg-secondary text-secondary-foreground shrink-0">
                                <Tag className="size-3.5" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="font-display text-xs sm:text-sm font-bold text-foreground break-words leading-snug">
                                  {linha.linha}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {linha.sublinhas.length}{" "}
                                  {linha.sublinhas.length === 1 ? "sublinha" : "sublinhas"} ·{" "}
                                  {linha.totalItens.toLocaleString("pt-BR")}{" "}
                                  {linha.totalItens === 1 ? "item" : "itens"}
                                </p>
                              </div>
                            </div>
                            <Badge variant="secondary" className="text-[10px] sm:text-xs shrink-0">
                              {linha.totalItens.toLocaleString("pt-BR")}
                            </Badge>
                          </div>
                        </AccordionTrigger>

                        <AccordionContent className="pt-1 pb-3">
                          <Accordion type="multiple" className="space-y-2">
                            {linha.sublinhas.map((sub) => (
                              <PainelSublinha key={sub.familia} sublinha={sub} />
                            ))}
                          </Accordion>
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </AppShell>
  );
}

function PainelSublinha({ sublinha }: { sublinha: SublinhaView }) {
  const [limiteItens, setLimiteItens] = useState(TAMANHO_PAGINA_ITENS);
  const qtdCafe = sublinha.cafeProdutos.length;
  const qtdMs = sublinha.milhoProdutos.length;
  const itensVisiveis = sublinha.itensFiltrados.slice(0, limiteItens);
  const restantes = sublinha.itensFiltrados.length - itensVisiveis.length;

  return (
    <AccordionItem
      value={sublinha.familia}
      className="rounded-xl border border-border/70 bg-card px-2.5 sm:px-3.5 overflow-hidden"
    >
      <AccordionTrigger className="hover:no-underline py-2.5">
        <div className="flex items-center justify-between w-full min-w-0 pr-2 text-left gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="grid size-7 place-items-center rounded-lg bg-gold/10 text-gold shrink-0">
              <Package className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xs sm:text-sm font-semibold text-foreground break-words leading-snug">
                {sublinha.sublinha}
              </p>
              <p className="text-[10px] sm:text-[11px] text-muted-foreground break-words [overflow-wrap:anywhere] mt-0.5">
                {sublinha.familia}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
            {qtdCafe > 0 && (
              <Badge
                variant="outline"
                className="border-primary/40 text-primary bg-primary/5 text-[10px]"
              >
                {qtdCafe} Café
              </Badge>
            )}
            {qtdMs > 0 && (
              <Badge
                variant="outline"
                className="border-gold/50 text-gold bg-gold/10 text-[10px]"
              >
                {qtdMs} Milho/Soja
              </Badge>
            )}
            <Badge variant="outline" className="text-[10px] font-semibold">
              {sublinha.itensFiltrados.length}{" "}
              {sublinha.itensFiltrados.length === 1 ? "item" : "itens"}
            </Badge>
          </div>
        </div>
      </AccordionTrigger>

      <AccordionContent className="pt-2 pb-3.5 space-y-4">
        {/* Fichas técnicas vinculadas do Programa de Uso Geral */}
        {qtdCafe > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-primary border-b border-border/60 pb-1">
              Fichas Técnicas — Café ({qtdCafe})
            </h4>
            <Accordion type="multiple" className="space-y-2">
              {sublinha.cafeProdutos.map((p) => (
                <FichaItemCafe key={`cafe-${p.id}`} produto={p} />
              ))}
            </Accordion>
          </div>
        )}

        {qtdMs > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-gold border-b border-border/60 pb-1">
              Fichas Técnicas — Milho & Soja ({qtdMs})
            </h4>
            <Accordion type="multiple" className="space-y-2">
              {sublinha.milhoProdutos.map((p) => (
                <FichaItemMilhoSoja key={`ms-${p.id}`} produto={p} />
              ))}
            </Accordion>
          </div>
        )}

        {/* Itens comerciais (SKUs) da planilha Família Comercial Insumos */}
        {sublinha.itensFiltrados.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border/60 pb-1">
              Itens Comerciais ({sublinha.itensFiltrados.length})
            </h4>
            <div className="divide-y divide-border/50 rounded-xl border border-border/60 bg-muted/15">
              {itensVisiveis.map((item, idx) => {
                const temFicha = item.cafeIds.length > 0 || item.milhoSojaIds.length > 0;
                return (
                  <div
                    key={`${item.item || idx}-${item.descricao}`}
                    className="p-2.5 sm:p-3 flex flex-col gap-1.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.item && (
                            <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-bold text-secondary-foreground">
                              #{item.item}
                            </span>
                          )}
                          <p className="text-xs sm:text-sm font-semibold text-foreground break-words">
                            {item.descricao}
                          </p>
                        </div>
                        {item.fornecedor && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground break-words">
                            {item.fornecedor}
                          </p>
                        )}
                      </div>

                      {temFicha && (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] gap-1 shrink-0"
                        >
                          <CheckCircle2 className="size-3" />
                          {item.cafeIds.length > 0 && item.milhoSojaIds.length > 0
                            ? "Ficha Café e Milho/Soja"
                            : item.cafeIds.length > 0
                              ? "Ficha Café"
                              : "Ficha Milho/Soja"}
                        </Badge>
                      )}
                    </div>

                    {item.culturas.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {item.culturas.map((c, cIdx) => {
                          const detalhes = [
                            c.dosagem ? `Dose: ${c.dosagem}` : null,
                            c.aplicacoes ? `${c.aplicacoes} aplic.` : null,
                            c.inicio && c.fim ? `${c.inicio}–${c.fim}` : c.inicio || c.fim || null,
                          ]
                            .filter(Boolean)
                            .join(" · ");
                          return (
                            <Badge
                              key={`${c.cultura}-${cIdx}`}
                              variant="secondary"
                              className="text-[10px] font-normal max-w-full break-words whitespace-normal text-left"
                            >
                              <strong className="mr-1">{c.cultura}</strong>
                              {detalhes ? `· ${detalhes}` : ""}
                            </Badge>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {restantes > 0 && (
              <div className="pt-1 text-center">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLimiteItens((v) => v + TAMANHO_PAGINA_ITENS)}
                  className="text-xs"
                >
                  Mostrar mais (+{Math.min(restantes, TAMANHO_PAGINA_ITENS)} de {restantes}{" "}
                  restantes)
                </Button>
              </div>
            )}
          </div>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}

function FichaItemCafe({ produto: p }: { produto: ProdutoCafe }) {
  const legenda = [p.ingrediente || p.grupo, p.fornecedor]
    .filter(Boolean)
    .map((s) => String(s).replace(/\.{2,}/g, " ").trim())
    .join(" · ");

  return (
    <AccordionItem
      value={`cafe-${p.id}`}
      className="panel border border-border/60 px-2.5 sm:px-4 rounded-xl bg-background overflow-hidden"
    >
      <AccordionTrigger className="py-3 hover:no-underline">
        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3 text-left pr-1">
          <span className="mt-0.5 grid size-8 sm:size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
            <FlaticonCoffee size={18} className="sm:size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-xs sm:text-[15px] font-semibold text-foreground break-words leading-snug">
              {p.produto}
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs text-muted-foreground break-words line-clamp-2 leading-tight">
              {legenda}
            </p>
          </div>
        </div>
      </AccordionTrigger>
      <AccordionContent className="space-y-4 sm:space-y-5 pb-4 sm:pb-5">
        {p.ingrediente && <Campo rotulo="Ingrediente ativo">{p.ingrediente}</Campo>}
        {p.familia && <Campo rotulo="Família">{p.familia}</Campo>}

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Dosagem por estágio
          </p>
          <div className="mt-2 grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {ESTAGIOS_CAFE.map((e) => {
              const val = p.dosagens[e];
              const ehNa = !val || val === "NA" || val === "N/A" || val === "-";
              return (
                <div
                  key={e}
                  className={
                    ehNa
                      ? "rounded-lg border border-border/40 bg-muted/20 px-3 py-2 opacity-60"
                      : "rounded-lg border border-border bg-muted/40 px-3 py-2 shadow-xs"
                  }
                >
                  <p className="text-xs text-muted-foreground">{e}</p>
                  <p
                    className={
                      ehNa
                        ? "font-display text-xs font-semibold text-muted-foreground/80 pt-0.5"
                        : "font-display text-sm font-semibold text-gold break-words leading-snug pt-0.5"
                    }
                  >
                    {ehNa ? "NA (Não se aplica)" : val}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {p.funcao && <Campo rotulo="Função">{p.funcao}</Campo>}
        {p.instrucoes && <Campo rotulo="Instruções de aplicação">{p.instrucoes}</Campo>}

        <div className="flex flex-wrap gap-2 min-w-0">
          {p.grupo && (
            <Badge
              variant="secondary"
              className="max-w-full break-words [overflow-wrap:anywhere] whitespace-normal text-left"
            >
              {p.grupo}
            </Badge>
          )}
          {p.familia && (
            <Badge
              variant="outline"
              className="border-blue-500/30 text-blue-400 max-w-full break-words [overflow-wrap:anywhere] whitespace-normal text-left"
            >
              {p.familia}
            </Badge>
          )}
          <Badge variant="outline" className="max-w-full break-words whitespace-normal text-left">
            Café
          </Badge>
          <Carencia dias={p.carencia} />
        </div>

        <AcoesFichaProduto
          p={{
            titulo: p.produto,
            cultura: "Café",
            ingrediente: p.ingrediente,
            fornecedor: p.fornecedor,
            grupo: p.grupo,
            linha: p.linha,
            sublinha: p.sublinha,
            familia: p.familia,
            dosagens: p.dosagens,
            funcao: p.funcao,
            instrucoes: p.instrucoes,
            carencia: p.carencia,
          }}
        />
      </AccordionContent>
    </AccordionItem>
  );
}

function FichaItemMilhoSoja({ produto: p }: { produto: ProdutoMilhoSoja }) {
  const legenda = [p.composicao || p.grupo, p.cultura, p.fornecedor]
    .filter(Boolean)
    .map((s) => String(s).replace(/\.{2,}/g, " ").trim())
    .join(" · ");

  return (
    <AccordionItem
      value={`milho-${p.id}`}
      className="panel border border-border/60 px-2.5 sm:px-4 rounded-xl bg-background overflow-hidden"
    >
      <AccordionTrigger className="py-3 hover:no-underline">
        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3 text-left pr-1">
          <span className="mt-0.5 grid size-8 sm:size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
            <FlaticonCornSoy size={18} className="sm:size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-xs sm:text-[15px] font-semibold text-foreground break-words leading-snug">
              {p.produto}
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs text-muted-foreground break-words line-clamp-2 leading-tight">
              {legenda}
            </p>
          </div>
        </div>
      </AccordionTrigger>
      <AccordionContent className="space-y-4 sm:space-y-5 pb-4 sm:pb-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {p.dosagem && <Campo rotulo="Dosagem">{p.dosagem}</Campo>}
          {p.composicao && <Campo rotulo="Composição">{p.composicao}</Campo>}
          {p.familia && <Campo rotulo="Família">{p.familia}</Campo>}
        </div>
        {p.funcao && <Campo rotulo="Função">{p.funcao}</Campo>}
        {p.instrucoes && <Campo rotulo="Instruções de aplicação">{p.instrucoes}</Campo>}
        <div className="flex flex-wrap gap-2 min-w-0">
          {p.grupo && (
            <Badge
              variant="secondary"
              className="max-w-full break-words [overflow-wrap:anywhere] whitespace-normal text-left"
            >
              {p.grupo}
            </Badge>
          )}
          {p.familia && (
            <Badge
              variant="outline"
              className="border-blue-500/30 text-blue-400 max-w-full break-words [overflow-wrap:anywhere] whitespace-normal text-left"
            >
              {p.familia}
            </Badge>
          )}
          {p.cultura && (
            <Badge variant="outline" className="max-w-full break-words whitespace-normal text-left">
              {p.cultura}
            </Badge>
          )}
          <Carencia dias={p.carencia} />
        </div>

        <AcoesFichaProduto
          p={{
            titulo: p.produto,
            cultura: p.cultura || "Milho / Soja",
            ingrediente: p.composicao,
            fornecedor: p.fornecedor,
            grupo: p.grupo,
            linha: p.linha,
            sublinha: p.sublinha,
            familia: p.familia,
            dosagemUnica: p.dosagem,
            funcao: p.funcao,
            instrucoes: p.instrucoes,
            carencia: p.carencia,
          }}
        />
      </AccordionContent>
    </AccordionItem>
  );
}
