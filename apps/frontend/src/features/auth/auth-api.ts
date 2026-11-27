import { z } from 'zod'
import { env } from '@/env'
import { api } from '@/lib/api-client'

export const signInSchema = z.object({
  email: z.email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe a senha.'),
})

export type SignInInput = z.infer<typeof signInSchema>

const signInResponseSchema = z.object({ access_token: z.string().min(1) })

/**
 * Autentica no backend. Contrato esperado (ajuste aqui se o backend usar outro):
 * POST {VITE_AUTH_LOGIN_PATH} com { email, password } → 200/201 { access_token }.
 */
export async function requestAccessToken(input: SignInInput): Promise<string> {
  const response = await api.post(env.VITE_AUTH_LOGIN_PATH, input, {
    auth: false,
    schema: signInResponseSchema,
  })
  return response.access_token
}
