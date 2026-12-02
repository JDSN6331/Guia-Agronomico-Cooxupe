import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Layers, Package, Search, X } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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
        content: "Consulte todas as famílias de produtos e os itens que compõem cada família.",
      },
    ],
  }),
  component: PaginaFamiliasProdutos,
});

const TAMANHO_PAGINA_PRODUTOS = 60;

function chaveProduto(nome: string): string {
  return normalizar(nome)
    .replace(/[^a-z0-9+%]+/g, "")
    .trim();
}

function PaginaFamiliasProdutos() {
  const programa = usePrograma();
  const catalogoFamilias = catalogoFamiliasJson as CatalogoFamiliasComerciais;
  const [termo, setTermo] = useState("");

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

  // Busca exclusivamente pelo nome da família
  const familiasFiltradas = useMemo(() => {
    const palavras = normalizar(termo).split(/\s+/).filter(Boolean);
    if (palavras.length === 0) return familiasCompletas;

    return familiasCompletas.filter((fam) => {
      const alvo = normalizar(`${fam.familia} ${fam.familia.replace(/\./g, " ")}`);
      return palavras.every((palavra) => alvo.includes(palavra));
    });
  }, [familiasCompletas, termo]);

  return (
    <AppShell
      titulo="Família de Produtos"
      descricao="Consulte todas as famílias disponíveis e os produtos que compõem cada uma"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Painel de Busca Exclusiva por Família */}
        <div className="panel p-4 sm:p-5">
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
                  Exibindo {familiasFiltradas.length} de {familiasCompletas.length} famílias disponíveis
                </p>
              </div>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                placeholder="Buscar família..."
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
        </div>

        {/* Lista de Famílias e seus Produtos */}
        {familiasFiltradas.length === 0 ? (
          <div className="panel p-8 text-center space-y-2">
            <p className="font-semibold text-foreground">Nenhuma família encontrada</p>
            <p className="text-xs text-muted-foreground">
              Tente buscar por outro nome de família.
            </p>
            <Button size="sm" variant="outline" onClick={() => setTermo("")} className="mt-2 text-xs">
              Limpar busca
            </Button>
          </div>
        ) : (
          <Accordion type="multiple" className="space-y-2.5">
            {familiasFiltradas.map((fam) => (
              <CartaoFamilia key={fam.familia} fam={fam} />
            ))}
          </Accordion>
        )}
      </div>
    </AppShell>
  );
}

function CartaoFamilia({ fam }: { fam: FamiliaComercialConsolidada }) {
  const [limite, setLimite] = useState(TAMANHO_PAGINA_PRODUTOS);
  const visiveis = fam.produtos.slice(0, limite);
  const restantes = fam.produtos.length - visiveis.length;

  return (
    <AccordionItem
      value={fam.familia}
      className="panel px-3 sm:px-4 py-0.5 border border-border/80 rounded-2xl overflow-hidden"
    >
      <AccordionTrigger className="hover:no-underline py-3">
        <div className="flex items-center justify-between w-full min-w-0 pr-2 text-left gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary shrink-0">
              <Package className="size-4" />
            </span>
            <h3 className="min-w-0 flex-1 font-display text-xs sm:text-sm font-bold text-foreground break-words [overflow-wrap:anywhere] leading-snug">
              {fam.familia.replace(/\./g, " › ")}
            </h3>
          </div>

          <Badge variant="outline" className="text-[10px] sm:text-xs font-bold shrink-0">
            {fam.produtos.length} {fam.produtos.length === 1 ? "produto" : "produtos"}
          </Badge>
        </div>
      </AccordionTrigger>

      <AccordionContent className="pt-2.5 pb-4 space-y-3 border-t border-border/50">
        <div className="grid gap-2 sm:grid-cols-2">
          {visiveis.map((prod) => (
            <div
              key={`${fam.familia}::${prod.nome}`}
              className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 min-w-0 rounded-xl border border-border/70 bg-card px-3 py-2.5"
            >
              <div className="w-full min-w-0 flex-1">
                <p className="text-xs sm:text-sm font-semibold text-foreground break-words [overflow-wrap:anywhere] leading-snug">
                  {prod.nome}
                </p>
                {prod.fornecedor && (
                  <p className="text-[11px] text-muted-foreground break-words [overflow-wrap:anywhere] mt-0.5">
                    {prod.fornecedor}
                  </p>
                )}
              </div>

              {(prod.buscaCafe || prod.buscaMilhoSoja) && (
                <div className="flex flex-wrap items-center sm:justify-end gap-1.5 shrink-0">
                  {prod.buscaCafe && (
                    <Badge
                      variant="outline"
                      className="border-primary/40 bg-primary/10 text-primary text-[10px] font-semibold"
                    >
                      Café
                    </Badge>
                  )}
                  {prod.buscaMilhoSoja && (
                    <Badge
                      variant="outline"
                      className="border-gold/50 bg-gold/10 text-gold text-[10px] font-semibold"
                    >
                      Milho/Soja
                    </Badge>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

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
