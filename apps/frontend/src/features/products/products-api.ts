import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from '@/lib/api-client'

export const productComponentSchema = z.object({
  id: z.string(),
  component_code: z.string(),
  component: z.string(),
  length_mm: z.number(),
  width_mm: z.number(),
  thickness_mm: z.number(),
  dimensions: z.string(),
  /** null = ainda não conhecida (peça cadastrada pela importação). */
  quantity_per_product: z.number().nullable(),
  gauge: z.string().nullable(),
  machine_id: z.string(),
  setup_seconds: z.number(),
  piece_seconds: z.number(),
  pieces_per_cycle: z.number(),
  /** Aviso do cadastro automático para o PCP conferir. */
  review_note: z.string().nullable(),
  needs_review: z.boolean(),
})
export type ProductComponent = z.infer<typeof productComponentSchema>

export const productSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  active: z.boolean(),
  /** Alguma peça está para conferir. */
  needs_review: z.boolean(),
  components: z.array(productComponentSchema),
  created_at: z.string(),
  updated_at: z.string().nullable(),
})
export type Product = z.infer<typeof productSchema>

/** Peça enviada ao salvar; `id` mantém uma peça que já existe. */
export interface ProductComponentInput {
  id?: string
  component_code: string
  component: string
  length_mm: number
  width_mm: number
  thickness_mm: number
  quantity_per_product: number | null
  gauge: string | null
  machine_id: string
  setup_seconds: number
  piece_seconds: number
  pieces_per_cycle: number
  review_note: string | null
}

export interface ProductInput {
  code: string
  name: string
  active: boolean
  components: ProductComponentInput[]
}

const productResponse = z.object({ product: productSchema })

export const productsApi = {
  list: () => api.get('/products', { schema: z.object({ products: z.array(productSchema) }) }),
  get: (id: string) => api.get(`/products/${id}`, { schema: productResponse }),
  create: (input: ProductInput) => api.post('/products', input, { schema: productResponse }),
  update: (id: string, input: ProductInput) =>
    api.put(`/products/${id}`, input, { schema: productResponse }),
  remove: (id: string) => api.delete(`/products/${id}`),
}

export const productKeys = {
  all: ['products'] as const,
  detail: (id: string) => ['products', id] as const,
}

export const productsQuery = () =>
  queryOptions({
    queryKey: productKeys.all,
    queryFn: () => productsApi.list(),
    select: (data) => data.products,
  })

export const productQuery = (id: string) =>
  queryOptions({
    queryKey: productKeys.detail(id),
    queryFn: () => productsApi.get(id),
    select: (data) => data.product,
  })

export function useSaveProduct() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, ...input }: ProductInput & { id?: string }) =>
      id ? productsApi.update(id, input) : productsApi.create(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: productKeys.all }),
  })
}

export function useDeleteProduct() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => productsApi.remove(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: productKeys.all }),
  })
}
