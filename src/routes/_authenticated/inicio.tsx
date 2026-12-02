import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Gauge, Layers, TriangleAlert } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import catalogoFamiliasJson from "@/data/familias-comerciais.json";
import { unicos } from "@/data/programa";
import type { CatalogoFamiliasComerciais } from "@/lib/familias-import";
import { usePrograma } from "@/lib/use-programa";
import { useAuth } from "@/lib/auth";
import { APP } from "@/lib/app-config";
import {
  FlaticonCoffee,
  FlaticonCornSoy,
  FlaticonCalendar,
  FlaticonCalculator,
  FlaticonTankMix,
} from "@/components/flaticon-icons";

export const Route = createFileRoute("/_authenticated/inicio")({
  head: () => ({
    meta: [
      { title: "Início | AgroBase" },
      {
        name: "description",
        content:
          "Painel inicial da base de conhecimento: catálogos de Café, Milho e Soja, famílias de produtos, calculadora de dosagem e calendário de manejo do Guia Agronômico AgroBase.",
      },
      { property: "og:title", content: "Início | AgroBase" },
      {
        property: "og:description",
        content: "Painel inicial da base de conhecimento técnico AgroBase.",
      },
    ],
  }),
  component: Inicio,
});

const ATALHOS = [
  {
    to: "/cafe",
    icon: FlaticonCoffee,
    titulo: "Café",
    texto: "Dosagens por estágio: viveiro, plantio, formação, produção e esqueletamento.",
  },
  {
    to: "/milho-soja",
    icon: FlaticonCornSoy,
    titulo: "Milho e Soja",
    texto: "Defensivos, fertilizantes e bioestimulantes com dosagem e instruções de uso.",
  },
  {
    to: "/familia-produtos",
    icon: Layers,
    titulo: "Família de Produtos",
    texto: "Produtos categorizados por famílias técnicas de defensivos e insumos agronômicos.",
  },
  {
    to: "/calendario",
    icon: FlaticonCalendar,
    titulo: "Calendário de Manejo",
    texto: "Janelas fenológicas do café adulto e em formação, com produtos por categoria.",
  },
  {
    to: "/calculadora",
    icon: FlaticonCalculator,
    titulo: "Calculadora de Dosagem",
    texto: "Cálculo instantâneo de produto comercial, calda total e reabastecimentos.",
  },
  {
    to: "/calculadora-vazao",
    icon: Gauge,
    titulo: "Calculadora de Vazão",
    texto: "Calibração técnica de bicos (L/min) e velocidade para turboatomizadores, barras e herbicidas.",
  },
  {
    to: "/mistura-calda",
    icon: FlaticonTankMix,
    titulo: "Mistura de Calda",
    texto: "Guia passo a passo da ordem de adição de produtos e prevenção de coalhadas.",
  },
] as const;

function Inicio() {
  const programa = usePrograma();
  const { user, isAdmin } = useAuth();
  const nome = (user?.nomeCompleto || user?.email || "").split(" ")[0];

  const fornecedores = unicos([
    ...programa.cafe.map((p) => p.fornecedor),
    ...programa.milhoSoja.map((p) => p.fornecedor),
  ].filter(Boolean)).length;

  const catalogoFamilias = catalogoFamiliasJson as CatalogoFamiliasComerciais;
  const familiasOficiais = catalogoFamilias.grupos.flatMap((g) =>
    g.linhas.flatMap((l) => l.sublinhas.map((s) => s.familia)),
  );
  const familias = unicos([
    ...familiasOficiais,
    ...programa.cafe.map((p) => p.familia),
    ...programa.milhoSoja.map((p) => p.familia),
  ].filter(Boolean)).length;

  const metricas = [
    { valor: programa.cafe.length, rotulo: "Produtos Café" },
    { valor: programa.milhoSoja.length, rotulo: "Produtos Milho e Soja" },
    { valor: familias, rotulo: "Famílias de Produtos" },
    { valor: fornecedores, rotulo: "Fornecedores" },
    { valor: programa.calendarioAdulto.length + programa.calendarioFormacao.length, rotulo: "Janelas de Manejo" },
    { valor: programa.nutrientes?.length || 5, rotulo: "Grupos de Nutrientes" },
  ];

  return (
    <AppShell
      titulo="Início"
      descricao={nome ? `Olá, ${nome} — ${APP.nomeCompleto}` : APP.nomeCompleto}
    >
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Banner Principal — Verde Profundo Elegante com Alta Legibilidade em Todos os Temas */}
        <section
          className="relative overflow-hidden rounded-3xl p-7 sm:p-10 shadow-2xl transition-all"
          style={{
            background: "linear-gradient(135deg, #071e11 0%, #123d24 55%, #0a2516 100%)",
            border: "1px solid rgba(212, 176, 84, 0.4)",
            boxShadow: "0 20px 50px rgba(7, 30, 17, 0.35)",
          }}
        >
          <div className="field-grid absolute inset-0 opacity-15 pointer-events-none" />
          <div
            className="pointer-events-none absolute -right-20 -top-20 size-80 rounded-full blur-3xl opacity-30"
            style={{ background: "radial-gradient(circle, #d4b054, transparent 70%)" }}
          />

          <div className="relative z-10 flex flex-col justify-between gap-8 sm:flex-row sm:items-center">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3.5xl">
                Programa de Manejo Agronômico
              </h2>
              <span
                className="mt-3.5 block h-0.5 w-32 rounded-full"
                style={{ background: "linear-gradient(90deg, #d4b054 0%, transparent 100%)" }}
              />
              <p className="mt-4 text-sm sm:text-[14.5px] leading-relaxed text-emerald-100/90 font-medium">
                Consulte produtos por cultura, ingrediente ativo, fornecedor ou família. Cada ficha traz
                dosagem por estágio, instruções de aplicação, função e intervalo de segurança.
              </p>

              <div className="mt-4 rounded-xl border border-[#d4b054]/40 bg-[#d4b054]/15 p-3.5 text-xs sm:text-sm text-[#d4b054] font-medium leading-relaxed">
                <p className="font-bold text-white">Base de Conhecimento Técnico AgroBase</p>
                <p className="mt-0.5 opacity-90 text-emerald-100">
                  Consulte sempre a bula oficial e o receituário agronômico antes da aplicação.
                </p>
              </div>
            </div>

            <img
              src="/logo.png"
              alt="Guia Agronômico AgroBase"
              className="size-32 shrink-0 object-contain drop-shadow-2xl sm:size-44"
            />
          </div>
        </section>

        {/* Métricas com destaque dourado */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {metricas.map((m) => (
            <div
              key={m.rotulo}
              className="panel relative overflow-hidden p-4 transition-all hover:border-gold/50 hover:shadow-lifted"
            >
              <span className="absolute inset-x-0 top-0 h-0.5 bg-gold/70" />
              <p className="font-display text-3xl font-bold text-gold">{m.valor}</p>
              <p className="mt-1 text-xs font-medium leading-snug text-muted-foreground">{m.rotulo}</p>
            </div>
          ))}
        </section>

        {/* Atalhos Rápidos */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ATALHOS.map((a) => (
            <Link
              key={a.to}
              to={a.to}
              className="panel group p-5 transition-all hover:border-gold/50 hover:shadow-lifted"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground transition-colors group-hover:bg-gold/15 group-hover:text-gold">
                <a.icon size={22} />
              </span>
              <h3 className="mt-4 flex items-center gap-2 font-display text-base font-semibold">
                {a.titulo}
                <ArrowRight className="size-4 -translate-x-1 text-gold opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{a.texto}</p>
            </Link>
          ))}
        </section>

        <section className="flex gap-3 rounded-xl border border-terra/40 bg-terra/10 p-4">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-terra" />
          <p className="text-sm leading-relaxed text-foreground/80">
            <strong className="font-semibold">Uso responsável.</strong> As recomendações são
            orientativas e não substituem a bula, o receituário agronômico nem a avaliação de campo.
            Sempre verifique o intervalo de segurança antes da colheita.
          </p>
        </section>

        {isAdmin && (
          <section className="panel border-gold/25 p-5">
            <h3 className="font-display text-base font-semibold flex items-center gap-2">
              <span className="inline-block size-2 rounded-full bg-gold" />
              Gestão do Sistema
            </h3>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Convide novos integrantes, gerencie usuários e faça atualizações ou exportação da base de dados.
            </p>
            <Link
              to="/usuarios"
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold transition-colors hover:bg-accent"
            >
              Acessar Gestão do Sistema <ArrowRight className="size-4 text-gold" />
            </Link>
          </section>
        )}
      </div>
    </AppShell>
  );
}
