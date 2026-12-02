import { useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Layers, Package, Search, X } from "lucide-react";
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
import { FlaticonCoffee, FlaticonCornSoy } from "@/components/flaticon-icons";
import catalogoFamiliasJson from "@/data/familias-comerciais.json";
import { normalizar } from "@/data/programa";
import type { ProdutoCafe, ProdutoMilhoSoja } from "@/data/programa";
import type {
  CatalogoFamiliasComerciais,
  FamiliaComercialConsolidada,
  ProdutoFamiliaComercial,
} from "@/lib/familias-import";
import { usePrograma } from "@/lib/use-programa";

export const Route = createFileRoute("/_authenticated/familia-produtos")({
  head: () => ({
    meta: [
      { title: "Família de Produtos | AgroBase" },
      {
        name: "description",
        content:
          "Consulte todas as famílias de produtos e veja exatamente quais produtos compõem cada família e onde pesquisá-los.",
      },
    ],
  }),
  component: PaginaFamiliasProdutos,
});

const TAMANHO_PAGINA_PRODUTOS = 60;

type OndePesquisar = "todos" | "cafe" | "milhoSoja";

type FamiliaView = FamiliaComercialConsolidada & {
  produtosFiltrados: ProdutoFamiliaComercial[];
};

function casaTermo(alvo: string, palavras: string[]): boolean {
  if (palavras.length === 0) return true;
  return palavras.every((p) => alvo.includes(p));
}

function chaveProduto(nome: string): string {
  return normalizar(nome)
    .replace(/[^a-z0-9+%]+/g, "")
    .trim();
}

function PaginaFamiliasProdutos() {
  const programa = usePrograma();
  const catalogoFamilias = catalogoFamiliasJson as CatalogoFamiliasComerciais;

  const [termo, setTermo] = useState("");
  const [grupoFiltro, setGrupoFiltro] = useState("todos");
  const [ondeFiltro, setOndeFiltro] = useState<OndePesquisar>("todos");
  const [abertas, setAbertas] = useState<string[]>([]);

  // Garante que eventuais alterações locais no Programa via upload também apareçam
  const familiasCompletas = useMemo<FamiliaComercialConsolidada[]>(() => {
    const mapa = new Map<
      string,
      {
        grupo: string;
        linha: string;
        sublinha: string;
        familia: string;
        totalSkus: number;
        produtos: Map<string, ProdutoFamiliaComercial>;
      }
    >();

    for (const f of catalogoFamilias.familias) {
      const prodMap = new Map<string, ProdutoFamiliaComercial>();
      for (const p of f.produtos) {
        prodMap.set(chaveProduto(p.nome), { ...p });
      }
      mapa.set(f.familia, {
        grupo: f.grupo,
        linha: f.linha,
        sublinha: f.sublinha,
        familia: f.familia,
        totalSkus: f.totalSkus,
        produtos: prodMap,
      });
    }

    const integrar = (
      lista: (ProdutoCafe | ProdutoMilhoSoja)[],
      campo: "buscaCafe" | "buscaMilhoSoja",
    ) => {
      for (const p of lista) {
        if (!p.familia) continue;
        let bucket = mapa.get(p.familia);
        if (!bucket) {
          bucket = {
            grupo: p.grupo || "Outros",
            linha: p.linha || p.grupo || "Outros",
            sublinha: p.sublinha || p.familia,
            familia: p.familia,
            totalSkus: 0,
            produtos: new Map(),
          };
          mapa.set(p.familia, bucket);
        }
        const key = chaveProduto(p.produto);
        const atual = bucket.produtos.get(key);
        if (!atual) {
          bucket.produtos.set(key, {
            nome: p.produto,
            ...(p.fornecedor ? { fornecedor: p.fornecedor } : {}),
            [campo]: p.produto,
          });
        } else if (!atual[campo]) {
          atual[campo] = p.produto;
        }
      }
    };

    integrar((programa.cafe || []) as ProdutoCafe[], "buscaCafe");
    integrar((programa.milhoSoja || []) as ProdutoMilhoSoja[], "buscaMilhoSoja");

    const cmp = (a: string, b: string) => a.localeCompare(b, "pt-BR");
    return Array.from(mapa.values())
      .map((b) => {
        const produtos = Array.from(b.produtos.values()).sort((a, c) => cmp(a.nome, c.nome));
        return {
          grupo: b.grupo,
          linha: b.linha,
          sublinha: b.sublinha,
          familia: b.familia,
          totalSkus: b.totalSkus,
          qtdCafe: produtos.filter((p) => Boolean(p.buscaCafe)).length,
          qtdMilhoSoja: produtos.filter((p) => Boolean(p.buscaMilhoSoja)).length,
          produtos,
        };
      })
      .sort((a, b) => cmp(a.familia, b.familia));
  }, [catalogoFamilias, programa]);

  const opcoesGrupos = useMemo(() => {
    const set = new Set<string>(catalogoFamilias.grupos);
    for (const f of familiasCompletas) set.add(f.grupo);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [catalogoFamilias.grupos, familiasCompletas]);

  const familiasFiltradas = useMemo<FamiliaView[]>(() => {
    const palavras = normalizar(termo).split(/\s+/).filter(Boolean);
    const temBusca = palavras.length > 0;

    const resultado: FamiliaView[] = [];

    for (const f of familiasCompletas) {
      if (grupoFiltro !== "todos" && f.grupo !== grupoFiltro) continue;
      if (ondeFiltro === "cafe" && f.qtdCafe === 0) continue;
      if (ondeFiltro === "milhoSoja" && f.qtdMilhoSoja === 0) continue;

      const baseProdutos = f.produtos.filter((p) => {
        if (ondeFiltro === "cafe") return Boolean(p.buscaCafe);
        if (ondeFiltro === "milhoSoja") return Boolean(p.buscaMilhoSoja);
        return true;
      });

      const familiaCasa =
        temBusca &&
        casaTermo(normalizar(`${f.grupo} ${f.linha} ${f.sublinha} ${f.familia}`), palavras);

      const produtosFiltrados =
        !temBusca || familiaCasa
          ? baseProdutos
          : baseProdutos.filter((p) =>
              casaTermo(
                normalizar(`${p.nome} ${p.fornecedor || ""} ${(p.culturas || []).join(" ")}`),
                palavras,
              ),
            );

      if (produtosFiltrados.length === 0 && !familiaCasa) continue;

      resultado.push({
        ...f,
        produtosFiltrados,
      });
    }

    return resultado;
  }, [familiasCompletas, termo, grupoFiltro, ondeFiltro]);

  // Auto-expande quando o usuário digita uma busca específica com até 12 famílias encontradas
  useEffect(() => {
    const q = termo.trim();
    if (q.length >= 2 && familiasFiltradas.length > 0 && familiasFiltradas.length <= 12) {
      setAbertas(familiasFiltradas.map((f) => f.familia));
    } else if (q.length === 0) {
      setAbertas([]);
    }
  }, [termo, familiasFiltradas]);

  const totalProdutosVisiveis = useMemo(
    () => familiasFiltradas.reduce((acc, f) => acc + f.produtosFiltrados.length, 0),
    [familiasFiltradas],
  );

  const filtrosAtivos =
    Boolean(termo.trim()) || grupoFiltro !== "todos" || ondeFiltro !== "todos";

  function limparFiltros() {
    setTermo("");
    setGrupoFiltro("todos");
    setOndeFiltro("todos");
    setAbertas([]);
  }

  return (
    <AppShell
      titulo="Família de Produtos"
      descricao="Consulte cada família, os produtos que a compõem e em qual catálogo pesquisar"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Painel de Busca e Filtros */}
        <div className="panel p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-gold/10 text-gold shrink-0">
                <Layers size={22} />
              </span>
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-foreground">
                  {familiasCompletas.length} Famílias de Produtos
                </h2>
                <p className="text-xs text-muted-foreground">
                  Veja os produtos que compõem cada família e clique em <strong>Café</strong> ou{" "}
                  <strong>Milho e Soja</strong> para consultar a ficha técnica · exibindo{" "}
                  <strong className="text-foreground">
                    {familiasFiltradas.length} famílias
                  </strong>{" "}
                  ({totalProdutosVisiveis.toLocaleString("pt-BR")} produtos)
                </p>
              </div>
            </div>

            <div className="relative w-full sm:w-96">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                placeholder="Buscar por família ou produto (ex.: Florada Café, Azimut)..."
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

          <div className="grid gap-3 border-t border-border/60 pt-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Grupo
              </label>
              <Select value={grupoFiltro} onValueChange={setGrupoFiltro}>
                <SelectTrigger className="h-9 text-xs rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="todos">Todos os grupos ({opcoesGrupos.length})</SelectItem>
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
                Onde pesquisar
              </label>
              <Select
                value={ondeFiltro}
                onValueChange={(v) => setOndeFiltro(v as OndePesquisar)}
              >
                <SelectTrigger className="h-9 text-xs rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todas as famílias e produtos</SelectItem>
                  <SelectItem value="cafe">Disponíveis em Café</SelectItem>
                  <SelectItem value="milhoSoja">Disponíveis em Milho e Soja</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {filtrosAtivos && (
            <div className="flex justify-end">
              <Button size="sm" variant="ghost" onClick={limparFiltros} className="h-7 text-xs">
                <X className="mr-1 size-3.5" /> Limpar busca e filtros
              </Button>
            </div>
          )}
        </div>

        {/* Lista Direta de 1 Nível: Família -> Produtos */}
        {familiasFiltradas.length === 0 ? (
          <div className="panel p-8 text-center space-y-2">
            <p className="font-semibold text-foreground">Nenhuma família ou produto encontrado</p>
            <p className="text-xs text-muted-foreground">
              Tente buscar por outro nome de produto, fornecedor ou família.
            </p>
            <Button size="sm" variant="outline" onClick={limparFiltros} className="mt-2 text-xs">
              Limpar busca e filtros
            </Button>
          </div>
        ) : (
          <Accordion
            type="multiple"
            value={abertas}
            onValueChange={setAbertas}
            className="space-y-2.5"
          >
            {familiasFiltradas.map((fam) => (
              <CartaoFamilia key={fam.familia} fam={fam} />
            ))}
          </Accordion>
        )}
      </div>
    </AppShell>
  );
}

function CartaoFamilia({ fam }: { fam: FamiliaView }) {
  const [limite, setLimite] = useState(TAMANHO_PAGINA_PRODUTOS);
  const tituloLegivel =
    fam.linha !== fam.sublinha ? `${fam.linha} › ${fam.sublinha}` : fam.linha;
  const visiveis = fam.produtosFiltrados.slice(0, limite);
  const restantes = fam.produtosFiltrados.length - visiveis.length;

  return (
    <AccordionItem
      value={fam.familia}
      className="panel px-3 sm:px-4 py-0.5 border border-border/80 rounded-2xl overflow-hidden"
    >
      <AccordionTrigger className="hover:no-underline py-3">
        <div className="flex items-center justify-between w-full min-w-0 pr-2 text-left gap-3">
          <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
            <span className="mt-0.5 grid size-8 sm:size-9 place-items-center rounded-xl bg-primary/10 text-primary shrink-0">
              <Package className="size-4" />
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  variant="secondary"
                  className="text-[10px] font-semibold px-2 py-0 h-5 shrink-0"
                >
                  {fam.grupo}
                </Badge>
                <h3 className="font-display text-xs sm:text-sm font-bold text-foreground break-words leading-snug">
                  {tituloLegivel}
                </h3>
              </div>
              <p className="text-[11px] text-muted-foreground break-words [overflow-wrap:anywhere]">
                {fam.familia}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
            {fam.qtdCafe > 0 && (
              <Badge
                variant="outline"
                className="hidden sm:inline-flex border-primary/40 text-primary bg-primary/5 text-[10px] font-semibold"
              >
                Café ({fam.qtdCafe})
              </Badge>
            )}
            {fam.qtdMilhoSoja > 0 && (
              <Badge
                variant="outline"
                className="hidden sm:inline-flex border-gold/50 text-gold bg-gold/10 text-[10px] font-semibold"
              >
                Milho/Soja ({fam.qtdMilhoSoja})
              </Badge>
            )}
            <Badge variant="outline" className="text-[10px] sm:text-xs font-bold">
              {fam.produtosFiltrados.length}{" "}
              {fam.produtosFiltrados.length === 1 ? "produto" : "produtos"}
            </Badge>
          </div>
        </div>
      </AccordionTrigger>

      <AccordionContent className="pt-2 pb-4 space-y-3 border-t border-border/50">
        {/* Atalhos para pesquisar a família inteira nos catálogos */}
        {(fam.qtdCafe > 0 || fam.qtdMilhoSoja > 0) && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/35 px-3 py-2">
            <span className="text-[11px] font-semibold text-muted-foreground">
              Pesquisar toda esta família em:
            </span>
            {fam.qtdCafe > 0 && (
              <Link
                to="/cafe"
                search={{ familia: fam.familia }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                <FlaticonCoffee size={14} />
                Abrir filtro em Café ({fam.qtdCafe})
                <ArrowRight className="size-3.5" />
              </Link>
            )}
            {fam.qtdMilhoSoja > 0 && (
              <Link
                to="/milho-soja"
                search={{ familia: fam.familia }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gold/50 bg-gold/10 px-2.5 py-1 text-xs font-semibold text-gold transition-colors hover:bg-gold hover:text-black"
              >
                <FlaticonCornSoy size={14} />
                Abrir filtro em Milho e Soja ({fam.qtdMilhoSoja})
                <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>
        )}

        {/* Grade de Produtos que compõem a família */}
        {visiveis.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2">
            Nenhum produto corresponde ao filtro selecionado nesta família.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {visiveis.map((prod) => (
              <div
                key={`${fam.familia}::${prod.nome}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-card px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-semibold text-foreground break-words leading-snug">
                    {prod.nome}
                  </p>
                  {prod.fornecedor && (
                    <p className="text-[11px] text-muted-foreground break-words mt-0.5">
                      {prod.fornecedor}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                  {prod.buscaCafe && (
                    <Link
                      to="/cafe"
                      search={{ q: prod.buscaCafe }}
                      title={`Pesquisar ${prod.buscaCafe} no catálogo de Café`}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                    >
                      <FlaticonCoffee size={13} />
                      <span>Café</span>
                      <ArrowRight className="size-3" />
                    </Link>
                  )}
                  {prod.buscaMilhoSoja && (
                    <Link
                      to="/milho-soja"
                      search={{ q: prod.buscaMilhoSoja }}
                      title={`Pesquisar ${prod.buscaMilhoSoja} no catálogo de Milho e Soja`}
                      className="inline-flex items-center gap-1 rounded-lg border border-gold/50 bg-gold/10 px-2 py-1 text-[11px] font-semibold text-gold transition-colors hover:bg-gold hover:text-black"
                    >
                      <FlaticonCornSoy size={13} />
                      <span>Milho e Soja</span>
                      <ArrowRight className="size-3" />
                    </Link>
                  )}
                  {!prod.buscaCafe && !prod.buscaMilhoSoja && (
                    <Badge
                      variant="secondary"
                      className="text-[10px] font-normal text-muted-foreground"
                    >
                      {prod.culturas?.length
                        ? prod.culturas.join(", ")
                        : "Portfólio Comercial"}
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {restantes > 0 && (
          <div className="pt-1 text-center">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setLimite((v) => v + TAMANHO_PAGINA_PRODUTOS)}
              className="text-xs"
            >
              Mostrar mais (+{Math.min(restantes, TAMANHO_PAGINA_PRODUTOS)} de {restantes}{" "}
              restantes)
            </Button>
          </div>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}
