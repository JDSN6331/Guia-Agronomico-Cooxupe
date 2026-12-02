import { z } from "zod";

const produto = z.object({
  id: z.string().min(1),
  produto: z.string().trim().min(1),
  fornecedor: z.string().optional(),
  grupo: z.string().optional(),
  linha: z.string().optional(),
  sublinha: z.string().optional(),
  familia: z.string().optional(),
  categoriaOriginal: z.string().optional(),
  instrucoes: z.string().optional(),
  funcao: z.string().optional(),
  carencia: z.string().optional(),
});
const calendario = z.object({
  id: z.string().min(1),
  janela: z.string().min(1),
  descricao: z.string(),
  nota: z.string().optional(),
  categorias: z.array(z.object({ categoria: z.string().min(1), produtos: z.array(z.string()) })),
});
export const programaSchema = z
  .object({
    versao: z.string().optional(),
    atualizadoEm: z.string().optional(),
    arquivoFonte: z.string().optional(),
    hashFonte: z.string().optional(),
    versaoBase: z.string().optional(),
    cafe: z
      .array(
        produto.extend({
          ingrediente: z.string().optional(),
          dosagens: z.record(z.string()),
          unidadeFormacao: z.string().optional(),
          unidadeProducao: z.string().optional(),
        }),
      )
      .min(1),
    milhoSoja: z
      .array(
        produto.extend({
          cultura: z.string().optional(),
          dosagem: z.string().optional(),
          composicao: z.string().optional(),
        }),
      )
      .min(1),
    nutrientes: z
      .array(z.object({ nutriente: z.string().min(1), produtos: z.array(z.string()) }))
      .min(1),
    calendarioAdulto: z.array(calendario).min(1),
    calendarioFormacao: z.array(calendario).min(1),
  })
  .superRefine((data, ctx) => {
    for (const key of ["cafe", "milhoSoja", "calendarioAdulto", "calendarioFormacao"] as const) {
      if (new Set(data[key].map((item) => item.id)).size !== data[key].length) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Há identificadores repetidos na base.",
        });
      }
    }
  });
