import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from '@/lib/api-client'
import { productKeys } from '../products/products-api'

export const SECTORS = [
  'otm',
  'pre_corte',
  'usinagem',
  'lixacao',
  'montagem',
  'pintura',
  'embalagem',
] as const
export type Sector = (typeof SECTORS)[number]

export const SECTOR_LABELS: Record<Sector, string> = {
  otm: 'OTM',
  pre_corte: 'Pré-corte',
  usinagem: 'Usinagem',
  lixacao: 'Lixação',
  montagem: 'Montagem',
  pintura: 'Pintura',
  embalagem: 'Embalagem',
}

const sectorTargetSchema = z.object({
  /** DONE = "ok" (já saiu); DATE = data em que tem que sair; UNKNOWN = vazio/erro. */
  status: z.enum(['DONE', 'DATE', 'UNKNOWN']),
  date: z.string().nullable(),
  raw: z.string(),
})
export type SectorTarget = z.infer<typeof sectorTargetSchema>

export const lotScheduleSchema = z.object({
  id: z.string(),
  line: z.string(),
  lot: z.string(),
  product: z.string(),
  quantity: z.number().nullable(),
  sectors: z.record(z.enum(SECTORS), sectorTargetSchema),
  source_line: z.number(),
  imported_at: z.string(),
})
export type LotSchedule = z.infer<typeof lotScheduleSchema>

const importLotSchedulesResultSchema = z.object({
  line: z.string(),
  lots: z.number(),
  rows: z.number(),
  warnings: z.array(z.object({ line: z.number(), message: z.string() })),
  /** Quantidades por produto preenchidas com a planilha (null se falhou). */
  products: z
    .object({
      components_filled: z.number(),
      products_updated: z.array(z.string()),
      components_still_missing: z.number(),
    })
    .nullable()
    .optional(),
})
export type ImportLotSchedulesResult = z.infer<typeof importLotSchedulesResultSchema>

/** Produto com código de item no início ("8193227 - Mesa…", "940224MI - Comoda…"). */
const ITEM_CODE = /^\d{5,}[A-Z]*\s*-/i
/** Parte do produto no fim do nome: "COMODA 6 A", "COMODA 5 CX B". */
const PART_SUFFIX = /\s+[AB]$/i

/** Nome do produto sem a parte A/B ("COMODA 6 B" → "COMODA 6"). */
export function productName(product: string) {
  return ITEM_CODE.test(product) ? product : product.replace(PART_SUFFIX, '')
}

const nameKey = (product: string) =>
  productName(product)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Deixa uma linha por produto do lote, como o PCP lê a planilha:
 * - tira as cores ("CRIADO MUDO" seguido de "FARMHOUSE BLACK", "RUSTIC
 *   WALNUT"…): linha abaixo de outra gravada do mesmo lote, sem código de item;
 * - junta as partes A/B do mesmo produto ("COMODA 6 A" e "COMODA 6 B" →
 *   "COMODA 6"), que têm os mesmos prazos.
 * Planilhas importadas antes do importador pular as cores ainda trazem essas linhas.
 */
export function productRows(schedules: LotSchedule[]): LotSchedule[] {
  const sorted = [...schedules].sort(
    (a, b) => a.line.localeCompare(b.line) || a.source_line - b.source_line,
  )
  const result: LotSchedule[] = []
  const seen = new Set<string>()
  let previous: LotSchedule | null = null

  for (const schedule of sorted) {
    const isColor =
      previous !== null &&
      previous.line === schedule.line &&
      previous.lot === schedule.lot &&
      schedule.source_line !== previous.source_line &&
      !ITEM_CODE.test(schedule.product)
    const key = `${schedule.line}|${schedule.lot}|${nameKey(schedule.product)}`

    previous = schedule

    if (isColor || seen.has(key)) continue

    seen.add(key)
    result.push({ ...schedule, product: productName(schedule.product) })
  }

  return result
}

const lotListSchema = z.object({
  schedules: z.array(lotScheduleSchema),
  /** Lotes com "ok" do PCP (joinha). */
  confirmations: z
    .array(z.object({ line: z.string(), lot: z.string(), confirmed_at: z.string() }))
    .default([]),
  /** OPs de cada lote nas máquinas: total (inclui concluídas) e pendentes. */
  lot_orders: z
    .array(z.object({ lot: z.string(), total: z.number(), pending: z.number() }))
    .default([]),
})
type LotList = z.infer<typeof lotListSchema>

/** Situação extra dos lotes: ok do PCP e OPs por lote. */
export interface LotExtras {
  /** Chaves "linha::lote" com ok do PCP. */
  confirmed: Set<string>
  lotOrders: Map<string, { total: number; pending: number }>
}

export const lotKey = (line: string, lot: string) => `${line}::${lot}`

function toExtras(data: LotList): LotExtras {
  return {
    confirmed: new Set(data.confirmations.map((item) => lotKey(item.line, item.lot))),
    lotOrders: new Map(data.lot_orders.map((item) => [item.lot, item])),
  }
}

export const lotSchedulesApi = {
  list: () => api.get('/lot-schedules', { schema: lotListSchema }),
  /** Ok do PCP no lote (joinha) ou tira o ok. */
  confirm: (input: { line: string; lot: string; confirmed: boolean }) =>
    api.put('/lot-schedules/confirmation', input),
  /** CSV exportado da planilha de lotes; substitui os lotes da linha. */
  import: (input: { csv: string; line?: string; fileName?: string }) =>
    api.post(
      '/lot-schedules/import',
      { csv: input.csv, line: input.line || undefined, file_name: input.fileName },
      { schema: importLotSchedulesResultSchema, timeoutMs: 60_000 },
    ),
}

const lotSchedulesKey = ['lot-schedules'] as const

export const lotSchedulesQuery = () =>
  queryOptions({
    queryKey: lotSchedulesKey,
    queryFn: () => lotSchedulesApi.list(),
    select: (data) => productRows(data.schedules),
  })

/** Mesma consulta da planilha, lendo o ok do PCP e as OPs por lote. */
export const lotExtrasQuery = () =>
  queryOptions({
    queryKey: lotSchedulesKey,
    queryFn: () => lotSchedulesApi.list(),
    select: toExtras,
  })

export function useConfirmLot() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: lotSchedulesApi.confirm,
    onSettled: () => queryClient.invalidateQueries({ queryKey: lotSchedulesKey }),
  })
}

export function useImportLotSchedules() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: lotSchedulesApi.import,
    meta: { skipErrorToast: true },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: lotSchedulesKey })
      // A planilha completa a quantidade por produto das peças cadastradas.
      await queryClient.invalidateQueries({ queryKey: productKeys.all })
    },
  })
}
