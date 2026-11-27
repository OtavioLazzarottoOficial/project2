import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from '@/lib/api-client'

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(['PCP', 'OPERADOR']),
  machine_id: z.string().nullable(),
  active: z.boolean(),
  created_at: z.string(),
})
export type User = z.infer<typeof userSchema>

/** Formulário único para criar e editar: senha obrigatória só na criação. */
export const userFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome.'),
    email: z.email('Informe um e-mail válido.'),
    role: z.enum(['PCP', 'OPERADOR']),
    machine_id: z.string().nullable(),
    active: z.boolean(),
    password: z.string(),
    isNew: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.role === 'OPERADOR' && !value.machine_id) {
      ctx.addIssue({
        code: 'custom',
        path: ['machine_id'],
        message: 'Escolha a máquina do operador.',
      })
    }

    if ((value.isNew || value.password) && value.password.length < 8) {
      ctx.addIssue({ code: 'custom', path: ['password'], message: 'Mínimo de 8 caracteres.' })
    }
  })
export type UserFormValues = z.infer<typeof userFormSchema>

const userResponse = z.object({ user: userSchema })

export const usersKeys = { all: ['users'] as const }

export const usersQuery = () =>
  queryOptions({
    queryKey: usersKeys.all,
    queryFn: () => api.get('/users', { schema: z.object({ users: z.array(userSchema) }) }),
    select: (data) => data.users,
  })

export function useSaveUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, values }: { id: string | null; values: UserFormValues }) => {
      const machine_id = values.role === 'OPERADOR' ? values.machine_id : null

      if (!id) {
        return api.post(
          '/users',
          {
            name: values.name,
            email: values.email,
            password: values.password,
            role: values.role,
            machine_id,
          },
          { schema: userResponse },
        )
      }

      return api.put(
        `/users/${id}`,
        {
          name: values.name,
          role: values.role,
          machine_id,
          active: values.active,
          ...(values.password ? { password: values.password } : {}),
        },
        { schema: userResponse },
      )
    },
    meta: { skipErrorToast: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersKeys.all }),
  })
}
