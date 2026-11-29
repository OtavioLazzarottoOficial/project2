import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from '@/lib/api-client'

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
})
export type ImportLotSchedulesResult = z.infer<typeof importLotSchedulesResultSchema>

export const lotSchedulesApi = {
  list: () =>
    api.get('/lot-schedules', {
      schema: z.object({ schedules: z.array(lotScheduleSchema) }),
    }),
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
    select: (data) => data.schedules,
  })

export function useImportLotSchedules() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: lotSchedulesApi.import,
    meta: { skipErrorToast: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: lotSchedulesKey }),
  })
}
