import type { z } from 'zod'
import { env } from '@/env'
import { authStore } from '@/features/auth/auth-store'

export class ApiError extends Error {
  readonly status: number
  readonly data: unknown

  constructor(message: string, status: number, data?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }

  /** Falha de rede, CORS ou timeout: a requisição não recebeu resposta HTTP. */
  get isNetworkError() {
    return this.status === 0
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

type QueryParams = Record<string, string | number | boolean | null | undefined>

export interface RequestOptions<TSchema extends z.ZodType | undefined = undefined> {
  method?: HttpMethod
  body?: unknown
  query?: QueryParams
  /** Valida e tipa a resposta. Recomendado em todas as chamadas que leem dados. */
  schema?: TSchema
  /** Envia o token de acesso. Padrão: true. */
  auth?: boolean
  headers?: HeadersInit
  signal?: AbortSignal
  timeoutMs?: number
}

type ResponseOf<TSchema> = TSchema extends z.ZodType ? z.output<TSchema> : unknown

export function buildUrl(path: string, query?: QueryParams, baseUrl = env.VITE_API_URL): URL {
  const base = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`)
  const url = new URL(path.replace(/^\/+/, ''), base)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
  }
  return url
}

function extractMessage(data: unknown, status: number): string {
  if (typeof data === 'object' && data !== null && 'message' in data) {
    const { message } = data as { message: unknown }
    if (typeof message === 'string' && message) return message
    if (Array.isArray(message) && message.length) return message.map(String).join('\n')
  }
  if (status === 401) return 'Sua sessão expirou. Entre novamente.'
  if (status === 403) return 'Você não tem permissão para esta ação.'
  if (status === 404) return 'Recurso não encontrado.'
  if (status >= 500) return 'O servidor encontrou um erro. Tente novamente em instantes.'
  return `A requisição falhou (HTTP ${status}).`
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined
  const text = await response.text()
  if (!text) return undefined
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('json')) {
    try {
      return JSON.parse(text)
    } catch {
      throw new ApiError('A API retornou um JSON inválido.', response.status)
    }
  }
  return text
}

function serializeBody(body: unknown): BodyInit | undefined {
  if (body === undefined) return undefined
  if (body instanceof FormData) return body
  return JSON.stringify(body)
}

export async function apiRequest<TSchema extends z.ZodType | undefined = undefined>(
  path: string,
  options: RequestOptions<TSchema> = {},
): Promise<ResponseOf<TSchema>> {
  const { method = 'GET', body, query, schema, auth = true, signal, timeoutMs = 15_000 } = options
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (body !== undefined && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  const token = auth ? authStore.getToken() : null
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const timeout = AbortSignal.timeout(timeoutMs)
  let response: Response
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: serializeBody(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    const message =
      error instanceof DOMException && error.name === 'TimeoutError'
        ? 'A API demorou para responder. Tente novamente.'
        : 'Não foi possível conectar à API. Verifique se ela está em execução e se esta origem está liberada no CORS.'
    throw new ApiError(message, 0)
  }

  const data = await readBody(response)

  if (!response.ok) {
    // Token recusado: encerra a sessão local; as rotas protegidas redirecionam para o login.
    if (response.status === 401 && token) authStore.clear()
    throw new ApiError(extractMessage(data, response.status), response.status, data)
  }

  if (!schema) return data as ResponseOf<TSchema>
  const result = schema.safeParse(data)
  if (!result.success) {
    throw new ApiError('A API retornou uma resposta em formato inesperado.', response.status, data)
  }
  return result.data as ResponseOf<TSchema>
}

type BodylessOptions<T extends z.ZodType | undefined> = Omit<RequestOptions<T>, 'method' | 'body'>

export const api = {
  get: <T extends z.ZodType | undefined = undefined>(path: string, options?: BodylessOptions<T>) =>
    apiRequest(path, { ...options, method: 'GET' }),
  post: <T extends z.ZodType | undefined = undefined>(
    path: string,
    body?: unknown,
    options?: BodylessOptions<T>,
  ) => apiRequest(path, { ...options, method: 'POST', body }),
  put: <T extends z.ZodType | undefined = undefined>(
    path: string,
    body?: unknown,
    options?: BodylessOptions<T>,
  ) => apiRequest(path, { ...options, method: 'PUT', body }),
  patch: <T extends z.ZodType | undefined = undefined>(
    path: string,
    body?: unknown,
    options?: BodylessOptions<T>,
  ) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: <T extends z.ZodType | undefined = undefined>(
    path: string,
    options?: BodylessOptions<T>,
  ) => apiRequest(path, { ...options, method: 'DELETE' }),
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'Algo deu errado. Tente novamente.'
}
