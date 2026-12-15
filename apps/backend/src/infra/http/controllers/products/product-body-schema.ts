import z from 'zod';

const MAX_SECONDS = 86_400;
const MAX_MM = 100_000;

export const productIdParamSchema = z.uuid();

export const productComponentBodySchema = z.object({
  /** Presente ao editar uma peça que já existe. */
  id: z.uuid().optional(),
  component_code: z.string().trim().min(1).max(40),
  component: z.string().trim().min(1).max(200),
  length_mm: z.number().positive().max(MAX_MM),
  width_mm: z.number().positive().max(MAX_MM),
  thickness_mm: z.number().positive().max(MAX_MM),
  /** null = ainda não conhecida (peça a conferir). */
  quantity_per_product: z.number().int().min(1).max(10_000).nullable(),
  gauge: z.string().trim().max(200).nullable().optional(),
  machine_id: z.uuid(),
  setup_seconds: z.number().min(0).max(MAX_SECONDS),
  piece_seconds: z.number().positive().max(MAX_SECONDS),
  pieces_per_cycle: z.number().int().min(1).max(10_000),
  /** Aviso do cadastro automático; null quando o PCP já conferiu. */
  review_note: z.string().trim().max(500).nullable().optional(),
});

export const productBodySchema = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  active: z.boolean().optional(),
  components: z.array(productComponentBodySchema).max(500),
});

export type ProductBody = z.infer<typeof productBodySchema>;

/** Converte o corpo validado na entrada dos casos de uso. */
export function toProductRequest(body: ProductBody) {
  return {
    ...body,
    components: body.components.map((item) => ({
      ...item,
      gauge: item.gauge ?? null,
      review_note: item.review_note ?? null,
    })),
  };
}
