import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { productionApi } from './production-api'

export const productionKeys = {
  machines: ['machines'] as const,
  queue: (machineId: string) => ['queue', machineId] as const,
  queues: ['queue'] as const,
  maps: ['map'] as const,
  map: (machineId: string, from: string, to: string) => ['map', machineId, from, to] as const,
}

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

/** Após mudar a fila ou o realizado, fila e mapa precisam ser recarregados. */
function useInvalidateProduction() {
  const queryClient = useQueryClient()

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: productionKeys.queues }),
      queryClient.invalidateQueries({ queryKey: productionKeys.maps }),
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

export function useRegisterProduction() {
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: ({ orderId, quantity }: { orderId: string; quantity: number }) =>
      productionApi.registerProduction(orderId, quantity),
    onSuccess: invalidate,
  })
}

export function useImportCsv() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateProduction()

  return useMutation({
    mutationFn: (csv: string) => productionApi.importCsv(csv),
    meta: { skipErrorToast: true },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: productionKeys.machines })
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
