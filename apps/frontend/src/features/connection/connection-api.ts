import type { ConnectionCheckResponse } from '@repo/shared/connection-check'
import { z } from 'zod'
import { api } from '@/lib/api-client'

const connectionCheckSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('backend'),
  message: z.string(),
}) satisfies z.ZodType<ConnectionCheckResponse>

/** Rota pública do backend usada para diagnosticar a comunicação e o CORS. */
export function checkConnection(): Promise<ConnectionCheckResponse> {
  return api.get('/connection', { auth: false, schema: connectionCheckSchema, timeoutMs: 5000 })
}
