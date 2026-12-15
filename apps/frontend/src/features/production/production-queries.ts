import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { productKeys } from '../products/products-api'
import { type NewOrderInput, type PlanDayItem, productionApi } from './production-api'

export const productionKeys = {
  machines: ['machines'] as const,
  queue: (machineId: string) => ['queue', machineId] as const,
  queues: ['queue'] as const,
  maps: ['map'] as const,
  map: (machineId: string, from: string, to: string) => ['map', machineId, from, to] as const,
  dashboard: ['dashboard'] as const,
  importedFiles: ['imported-files'] as const,
}

export const importedFilesQuery = () =>
  queryOptions({
    queryKey: productionKeys.importedFiles,
    queryFn: () => productionApi.listImportedFiles(),
    select: (data) => data.files,
  })

/** Painel do PCP; atualiza sozinho para acompanhar os apontamentos. */
export const dashboardQuery = () =>
  queryOptions({
    queryKey: productionKeys.dashboard,
    queryFn: () => productionApi.fetchDashboard(),
    refetchInterval: 60_000,
  })

export const machinesQuery = () =>
  queryOptions({
    queryKey: productionKeys.machines,
    queryFn: () => productionApi.listMachines(),
    select: (data) => data.machines,
  })

export const queueQuery = (machineId: string) =>
  queryOptions({
    queryKey: productionKeys.queue(machineId),
    queryFn: () => productionApi.fetchQueue(machineId),
  })

export const mapQuery = (machineId: string, from: string, to: string) =>
  queryOptions({
    queryKey: productionKeys.map(machineId, from, to),
    queryFn: () => productionApi.fetchMap(machineId, from, to),
  })

/** Após mudar a fila ou o realizado, fila, mapa e painel precisam ser recarregados. */
function useInvalidateProduction() {
  const queryClient = useQueryClient()

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: productionKeys.queues }),
      queryClient.invalidateQueries({ queryKey: productionKeys.maps }),
      queryClient.invalidateQueries({ queryKey: productionKeys.dashboard }),
    ])
}

export function useSequenceMachine() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: (machineId: string) => productionApi.sequence(machineId),
    onSuccess: invalidate,
  })
}

export function useMoveOrder() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: ({ orderId, position }: { orderId: string; position: number }) =>
      productionApi.moveOrder(orderId, position),
    onSettled: invalidate,
  })
}

export function useReorderQueue() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: ({
      machineId,
      ...body
    }: {
      machineId: string
      order_ids: string[]
      pin?: { date: string; order_ids: string[] }
    }) => productionApi.reorderQueue(machineId, body),
    onSettled: invalidate,
  })
}

export function useTransferOrder() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: ({
      orderId,
      machineId,
      position,
    }: {
      orderId: string
      machineId: string
      position?: number
    }) => productionApi.transferOrder(orderId, machineId, position),
    onSettled: invalidate,
  })
}

export function useRegisterProduction() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: ({ orderId, quantity }: { orderId: string; quantity: number }) =>
      productionApi.registerProduction(orderId, quantity),
    onSuccess: invalidate,
  })
}

export function usePlanOrderDay() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: ({ orderId, plannedDate }: { orderId: string; plannedDate: string | null }) =>
      productionApi.planOrderDay(orderId, plannedDate),
    onSettled: invalidate,
  })
}

export function usePlanOrderDays() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: (items: PlanDayItem[]) => productionApi.planOrderDays(items),
    onSettled: invalidate,
  })
}

export function useCreateOrder() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: (input: NewOrderInput) => productionApi.createOrder(input),
    meta: { skipErrorToast: true },
    onSuccess: invalidate,
  })
}

export function useDeleteOrder() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: (orderId: string) => productionApi.deleteOrder(orderId),
    onSettled: invalidate,
  })
}

export function useManualSequence() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: ({
      machineId,
      items,
    }: {
      machineId: string
      items: Array<{ order_id: string; planned_date: string | null }>
    }) => productionApi.manualSequence(machineId, items),
    onSettled: invalidate,
  })
}

export function useCorrectProduced() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: ({ orderId, producedQty }: { orderId: string; producedQty: number }) =>
      productionApi.correctProduced(orderId, producedQty),
    onSuccess: invalidate,
  })
}

export type ImportInput =
  { kind: 'pdf'; files: File[] } | { kind: 'csv'; csv: string; fileName?: string }

export function useImportOrders() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: (input: ImportInput) =>
      input.kind === 'pdf'
        ? productionApi.importPdf(input.files)
        : productionApi.importCsv(input.csv, input.fileName),
    meta: { skipErrorToast: true },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: productionKeys.machines })
      await queryClient.invalidateQueries({ queryKey: productionKeys.importedFiles })
      // A importação completa o cadastro de produtos.
      await queryClient.invalidateQueries({ queryKey: productKeys.all })
      await invalidate()
    },
  })
}

/** Exclui um arquivo importado; as OPs dele saem da fila, do mapa e do painel. */
export function useDeleteImportedFile() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: (fileId: string) => productionApi.deleteImportedFile(fileId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: productionKeys.importedFiles })
      await invalidate()
    },
  })
}

export function useCreateMachine() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (name: string) => productionApi.createMachine(name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productionKeys.machines }),
  })
}

export function useRenameMachine() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      productionApi.renameMachine(id, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productionKeys.machines }),
  })
}
