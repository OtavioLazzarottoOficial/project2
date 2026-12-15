import { z } from 'zod'
import { api } from '@/lib/api-client'

export const machineSchema = z.object({ id: z.string(), name: z.string() })
export type Machine = z.infer<typeof machineSchema>

export const previousActivityStatusSchema = z.enum(['LIBERADA', 'PARCIAL', 'BLOQUEADA'])
export type PreviousActivityStatus = z.infer<typeof previousActivityStatusSchema>

export const productionOrderSchema = z.object({
  id: z.string(),
  number: z.string(),
  machine_id: z.string(),
  /** Máquina do ERP quando o PCP moveu a OP para outra; senão null. */
  original_machine_id: z.string().nullable().default(null),
  /** Dia escolhido pelo PCP para fazer a OP ("aaaa-mm-dd"); null = pela entrega. */
  planned_date: z.string().nullable().default(null),
  /** No card "Para reorganizar" (fora dos dias do plano). */
  on_hold: z.boolean().default(false),
  /** Tempos ajustados pelo PCP (não vêm mais do ERP). */
  times_overridden: z.boolean().default(false),
  /** OP digitada na mão (não veio de PDF/CSV). */
  manual: z.boolean().default(false),
  product: z.string(),
  schedule_date: z.string(),
  lot: z.string(),
  component: z.string(),
  component_code: z.string(),
  dimensions: z.string(),
  area_m2: z.number(),
  gauge: z.string().nullable(),
  due_date: z.string(),
  required_qty: z.number(),
  produced_qty: z.number(),
  balance_qty: z.number(),
  previous_activity_qty: z.number(),
  previous_activity_status: previousActivityStatusSchema,
  pieces_per_cycle: z.number(),
  setup_seconds: z.number(),
  piece_seconds: z.number(),
  production_seconds: z.number(),
  sequence: z.number(),
  late: z.boolean(),
  completed: z.boolean(),
})
export type ProductionOrder = z.infer<typeof productionOrderSchema>

export const queueOrderSchema = productionOrderSchema.extend({
  effective_setup_seconds: z.number(),
})
export type QueueOrder = z.infer<typeof queueOrderSchema>

/** Capacidade diária da fábrica: horas × produtividade (padrão 8,8 h a 80%). */
const capacitySchema = z.object({
  daily_hours: z.number(),
  efficiency: z.number(),
  daily_seconds: z.number(),
})
export type FactoryCapacity = z.infer<typeof capacitySchema>

const queueSchema = z.object({
  machine: machineSchema,
  reference_date: z.string(),
  capacity: capacitySchema,
  orders: z.array(queueOrderSchema),
})
export type MachineQueue = z.infer<typeof queueSchema>

const quantityTotalsSchema = z.object({
  required_qty: z.number(),
  produced_qty: z.number(),
  balance_qty: z.number(),
  production_seconds: z.number(),
})

const groupTotalsSchema = quantityTotalsSchema.extend({
  area_m2: z.number(),
  previous_activity_qty: z.number(),
  pieces_per_cycle: z.number(),
  setup_seconds: z.number(),
  piece_seconds: z.number(),
})
export type GroupTotals = z.infer<typeof groupTotalsSchema>

const sequencingMapSchema = z.object({
  machine: machineSchema,
  from: z.string(),
  to: z.string(),
  reference_date: z.string(),
  groups: z.array(
    z.object({
      due_date: z.string(),
      late: z.boolean(),
      orders: z.array(productionOrderSchema),
      totals: groupTotalsSchema,
    }),
  ),
  totals: groupTotalsSchema,
  by_date: z.array(quantityTotalsSchema.extend({ due_date: z.string(), late: z.boolean() })),
  by_lot: z.array(
    quantityTotalsSchema.extend({ schedule_date: z.string(), lot: z.string(), late: z.boolean() }),
  ),
  sawmill: z.array(
    z.object({
      gauge: z.string(),
      required_m3: z.number(),
      produced_m3: z.number(),
      balance_m3: z.number(),
    }),
  ),
})
export type SequencingMap = z.infer<typeof sequencingMapSchema>

const importResultSchema = z.object({
  created: z.number(),
  updated: z.number(),
  machines_created: z.array(z.string()),
  /** Só na importação por PDF: máquina detectada em cada arquivo. */
  files: z
    .array(z.object({ name: z.string(), machines: z.array(z.string()), orders: z.number() }))
    .optional(),
  /** Cadastro de produtos completado com as OPs importadas (null se falhou). */
  catalog: z
    .object({
      products_created: z.array(z.string()),
      products_updated: z.array(z.string()),
      components_added: z.number(),
      components_to_review: z.number(),
      skipped: z.array(
        z.object({ product: z.string(), component: z.string().nullable(), reason: z.string() }),
      ),
    })
    .nullable()
    .optional(),
})
export type ImportResult = z.infer<typeof importResultSchema>

/** Arquivo importado (PDF/CSV) e as OPs que ainda pertencem a ele. */
const importedFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['PDF', 'CSV']),
  machines: z.array(z.string()),
  created_at: z.string(),
  orders: z.number(),
  pending_orders: z.number(),
  orders_with_production: z.number(),
  produced_qty: z.number(),
})
export type ImportedFile = z.infer<typeof importedFileSchema>

/** Corpo do 422 da importação: um erro por linha/campo. */
export const importErrorsSchema = z.object({
  message: z.string(),
  errors: z.array(
    z.object({
      line: z.number(),
      /** No PDF: "arquivo.pdf, pág. 2, OP 123" (não há linha de arquivo). */
      source: z.string().optional(),
      field: z.string(),
      message: z.string(),
    }),
  ),
})
export type ImportErrors = z.infer<typeof importErrorsSchema>

const machineDashboardSchema = z.object({
  machine: machineSchema,
  pending: z.object({
    orders: z.number(),
    balance_qty: z.number(),
    area_m2: z.number(),
    production_seconds: z.number(),
    setup_seconds: z.number(),
    late_orders: z.number(),
    late_balance_qty: z.number(),
    released: z.number(),
    partial: z.number(),
    blocked: z.number(),
  }),
  next_order: z
    .object({
      id: z.string(),
      number: z.string(),
      product: z.string(),
      component: z.string(),
      due_date: z.string(),
      balance_qty: z.number(),
      late: z.boolean(),
    })
    .nullable(),
  next_due_date: z.string().nullable(),
  week: z.object({
    from: z.string(),
    to: z.string(),
    orders: z.number(),
    completed_orders: z.number(),
    required_qty: z.number(),
    produced_qty: z.number(),
    balance_qty: z.number(),
    area_m2: z.number(),
    produced_area_m2: z.number(),
  }),
  plan: z.object({
    workdays: z.number(),
    finish_date: z.string().nullable(),
    late_orders: z.number(),
    first_day_seconds: z.number(),
  }),
  produced_today: z.number(),
})
export type MachineDashboard = z.infer<typeof machineDashboardSchema>

const dashboardSchema = z.object({
  reference_date: z.string(),
  capacity: capacitySchema,
  machines: z.array(machineDashboardSchema),
})
export type Dashboard = z.infer<typeof dashboardSchema>

/** OP digitada pelo PCP (sem PDF/CSV). */
export interface NewOrderInput {
  machine_id: string
  number: string
  product: string
  lot: string
  component: string
  dimensions: string
  gauge: string | null
  schedule_date: string
  due_date: string
  required_qty: number
  previous_activity_qty: number
  pieces_per_cycle: number
  setup_seconds: number
  piece_seconds: number
}

/** Dia de uma OP; `on_hold` manda para o card "Para reorganizar". */
export interface PlanDayItem {
  order_id: string
  planned_date: string | null
  on_hold?: boolean
}

export const productionApi = {
  fetchDashboard: () => api.get('/dashboard', { schema: dashboardSchema }),
  listMachines: () =>
    api.get('/machines', { schema: z.object({ machines: z.array(machineSchema) }) }),
  createMachine: (name: string) =>
    api.post('/machines', { name }, { schema: z.object({ machine: machineSchema }) }),
  renameMachine: (id: string, name: string) =>
    api.patch(`/machines/${id}`, { name }, { schema: z.object({ machine: machineSchema }) }),
  fetchQueue: (machineId: string) =>
    api.get(`/machines/${machineId}/queue`, { schema: queueSchema }),
  sequence: (machineId: string) =>
    api.post(`/machines/${machineId}/sequence`, undefined, {
      schema: z.object({ orders: z.array(queueOrderSchema) }),
    }),
  moveOrder: (orderId: string, position: number) =>
    api.patch(`/production-orders/${orderId}/position`, { position }),
  /** Nova ordem para um grupo de OPs (ex.: as de um dia); as demais não se movem. */
  reorderQueue: (
    machineId: string,
    body: { order_ids: string[]; pin?: { date: string; order_ids: string[] } },
  ) => api.put(`/machines/${machineId}/queue/order`, body),
  /** Move a OP para a fila de outra máquina (fim da fila, ou na posição). */
  transferOrder: (orderId: string, machineId: string, position?: number) =>
    api.patch(`/production-orders/${orderId}/machine`, { machine_id: machineId, position }),
  registerProduction: (orderId: string, quantity: number) =>
    api.post(
      `/production-orders/${orderId}/entries`,
      { quantity },
      { schema: z.object({ order: productionOrderSchema }) },
    ),
  /** Escolhe o dia em que a OP será feita; null volta ao automático (entrega). */
  planOrderDay: (orderId: string, plannedDate: string | null) =>
    api.patch(
      `/production-orders/${orderId}/planned-date`,
      { planned_date: plannedDate },
      { schema: z.object({ order: productionOrderSchema }) },
    ),
  createOrder: (input: NewOrderInput) =>
    api.post('/production-orders', input, {
      schema: z.object({ order: productionOrderSchema }),
    }),
  deleteOrder: (orderId: string) => api.delete(`/production-orders/${orderId}`),
  /** Sequenciamento digitado: fila inteira na ordem dada, com o dia de cada OP. */
  manualSequence: (
    machineId: string,
    items: Array<{ order_id: string; planned_date: string | null }>,
  ) => api.put(`/machines/${machineId}/queue/manual`, { items }),
  /** Dia de várias OPs de uma vez (ex.: levar os atrasados para a semana). */
  planOrderDays: (items: PlanDayItem[]) =>
    api.patch('/production-orders/planned-dates', { items }),
  /** Corrige o realizado para um total (pode diminuir); devolve a OP recalculada. */
  correctProduced: (orderId: string, producedQty: number) =>
    api.put(
      `/production-orders/${orderId}/produced`,
      { produced_qty: producedQty },
      { schema: z.object({ order: productionOrderSchema }) },
    ),
  importCsv: (csv: string, fileName?: string) =>
    api.post(
      '/production-orders/import',
      { csv, file_name: fileName },
      { schema: importResultSchema, timeoutMs: 60_000 },
    ),
  listImportedFiles: () =>
    api.get('/imports', { schema: z.object({ files: z.array(importedFileSchema) }) }),
  /** Exclui o arquivo e as OPs dele (com apontamentos), tirando-as da fila. */
  deleteImportedFile: (fileId: string) =>
    api.delete(`/imports/${fileId}`, { schema: z.object({ deleted_orders: z.number() }) }),
  /** Um ou mais "Mapa de Sequenciamento" em PDF do ERP (um por máquina). */
  importPdf: (files: File[]) => {
    const form = new FormData()
    for (const file of files) form.append('files', file)
    return api.post('/production-orders/import/pdf', form, {
      schema: importResultSchema,
      timeoutMs: 120_000,
    })
  },
  fetchMap: (machineId: string, from: string, to: string) =>
    api.get(`/machines/${machineId}/map`, { query: { from, to }, schema: sequencingMapSchema }),
}
