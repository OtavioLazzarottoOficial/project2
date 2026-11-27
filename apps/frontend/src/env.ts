import { z } from 'zod'

const envSchema = z.object({
  VITE_APP_NAME: z.string().min(1).default('Aplicação'),
  VITE_API_URL: z.url({
    protocol: /^https?$/,
    error: 'Configure VITE_API_URL com uma URL HTTP(S) válida.',
  }),
  VITE_AUTH_LOGIN_PATH: z.string().startsWith('/').default('/sessions'),
})

const parsed = envSchema.safeParse(import.meta.env)

if (!parsed.success) {
  throw new Error(
    `Variáveis de ambiente inválidas no .env do frontend:\n${z.prettifyError(parsed.error)}`,
  )
}

export const env = parsed.data
