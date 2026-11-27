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

const queueSchema = z.object({
  machine: machineSchema,
  reference_date: z.string(),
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
})
export type ImportResult = z.infer<typeof importResultSchema>

/** Corpo do 422 da importação: um erro por linha/campo. */
export const importErrorsSchema = z.object({
  message: z.string(),
  errors: z.array(z.object({ line: z.number(), field: z.string(), message: z.string() })),
})
export type ImportErrors = z.infer<typeof importErrorsSchema>

export const productionApi = {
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
  registerProduction: (orderId: string, quantity: number) =>
    api.post(
      `/production-orders/${orderId}/entries`,
      { quantity },
      { schema: z.object({ order: productionOrderSchema }) },
    ),
  importCsv: (csv: string) =>
    api.post(
      '/production-orders/import',
      { csv },
      { schema: importResultSchema, timeoutMs: 60_000 },
    ),
  fetchMap: (machineId: string, from: string, to: string) =>
    api.get(`/machines/${machineId}/map`, { query: { from, to }, schema: sequencingMapSchema }),
}
