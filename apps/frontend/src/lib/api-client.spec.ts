import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { authStore } from '@/features/auth/auth-store'
import { api, ApiError, buildUrl } from '@/lib/api-client'
import { makeTestToken } from '@/test/jwt'

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  authStore.clear()
})

describe('cliente da API', () => {
  it('monta a URL a partir de VITE_API_URL e ignora parâmetros vazios', () => {
    expect(buildUrl('/users', { page: 2, search: undefined }).toString()).toBe(
      'http://api.test/users?page=2',
    )
    expect(buildUrl('users', undefined, 'http://api.test/v1').toString()).toBe(
      'http://api.test/v1/users',
    )
  })

  it('envia o token e valida a resposta com o schema', async () => {
    const token = makeTestToken()
    authStore.setToken(token)
    const fetchSpy = vi.fn().mockResolvedValue(jsonResponse({ id: 1, name: 'Item' }))
    vi.stubGlobal('fetch', fetchSpy)

    const result = await api.get('/items/1', {
      schema: z.object({ id: z.number(), name: z.string() }),
    })

    expect(result).toEqual({ id: 1, name: 'Item' })
    const [url, init] = fetchSpy.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('http://api.test/items/1')
    expect(new Headers(init.headers).get('Authorization')).toBe(`Bearer ${token}`)
  })

  it('não envia o token quando auth é false e serializa o corpo em JSON', async () => {
    authStore.setToken(makeTestToken())
    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchSpy)

    await api.post('/sessions', { email: 'a@b.com' }, { auth: false })

    const [, init] = fetchSpy.mock.calls[0] as [URL, RequestInit]
    const headers = new Headers(init.headers)
    expect(headers.get('Authorization')).toBeNull()
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(init.body).toBe('{"email":"a@b.com"}')
  })

  it('usa a mensagem de erro do NestJS', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ message: ['email inválido', 'senha curta'] }, { status: 400 }),
        ),
    )
    await expect(api.post('/users', {})).rejects.toMatchObject({
      status: 400,
      message: 'email inválido\nsenha curta',
    })
  })

  it('encerra a sessão quando o token é recusado', async () => {
    authStore.setToken(makeTestToken())
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ message: 'Unauthorized' }, { status: 401 })),
    )

    await expect(api.get('/me')).rejects.toBeInstanceOf(ApiError)
    expect(authStore.getToken()).toBeNull()
  })

  it('converte falhas de rede em ApiError com status 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const error = await api.get('/items').catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).isNetworkError).toBe(true)
  })

  it('recusa respostas fora do contrato', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ id: 'texto' })))
    await expect(api.get('/items/1', { schema: z.object({ id: z.number() }) })).rejects.toThrow(
      'formato inesperado',
    )
  })
})
