import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from '@/lib/api-client'
import { productionKeys } from './production-queries'

export const processTimeSourceSchema = z.enum(['MANUAL', 'CRONOMETRADO'])
export type ProcessTimeSource = z.infer<typeof processTimeSourceSchema>

export const PROCESS_TIME_SOURCES: Record<ProcessTimeSource, string> = {
  MANUAL: 'Digitado',
  CRONOMETRADO: 'Cronometrado',
}

export const processTimeSchema = z.object({
  id: z.string(),
  machine_id: z.string(),
  component_code: z.string(),
  component: z.string(),
  setup_seconds: z.number(),
  cycle_seconds: z.number(),
  pieces_per_cycle: z.number(),
  piece_seconds: z.number(),
  source: processTimeSourceSchema,
  notes: z.string().nullable(),
  updated_at: z.string(),
})
export type ProcessTime = z.infer<typeof processTimeSchema>

/** Valores que o PCP digita (setup, ciclo e peças por ciclo). */
export interface ProcessTimeValues {
  setup_seconds: number
  cycle_seconds: number
  pieces_per_cycle: number
  source: ProcessTimeSource
  notes: string | null
}

export const processTimesApi = {
  list: () =>
    api.get('/process-times', { schema: z.object({ times: z.array(processTimeSchema) }) }),
  update: (id: string, values: ProcessTimeValues) => api.put(`/process-times/${id}`, values),
  remove: (id: string) => api.delete(`/process-times/${id}`),
  /** Tempos da OP; pode aplicar às OPs do mesmo componente e gravar no banco. */
  updateOrderTimes: (
    orderId: string,
    values: ProcessTimeValues & { apply_to_same_component: boolean; save_to_library: boolean },
  ) =>
    api.patch(`/production-orders/${orderId}/times`, values, {
      schema: z.object({ updated: z.number(), saved_to_library: z.boolean() }),
    }),
}

const processTimesKey = ['process-times'] as const

export const processTimesQuery = () =>
  queryOptions({
    queryKey: processTimesKey,
    queryFn: () => processTimesApi.list(),
    select: (data) => data.times,
  })

export function useUpdateOrderTimes() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      orderId,
      ...values
    }: ProcessTimeValues & {
      orderId: string
      apply_to_same_component: boolean
      save_to_library: boolean
    }) => processTimesApi.updateOrderTimes(orderId, values),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: productionKeys.queues }),
        queryClient.invalidateQueries({ queryKey: productionKeys.maps }),
        queryClient.invalidateQueries({ queryKey: productionKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: processTimesKey }),
      ]),
  })
}

export function useUpdateProcessTime() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, ...values }: ProcessTimeValues & { id: string }) =>
      processTimesApi.update(id, values),
    onSettled: () => queryClient.invalidateQueries({ queryKey: processTimesKey }),
  })
}

export function useDeleteProcessTime() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => processTimesApi.remove(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: processTimesKey }),
  })
}
