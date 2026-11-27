import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkConnection } from '@/features/connection/connection-api'

afterEach(() => {
  vi.unstubAllGlobals()
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('diagnóstico de conexão', () => {
  it('chama GET /connection na API configurada e valida o contrato', async () => {
    const body = { status: 'ok', service: 'backend', message: 'Conectado' }
    const fetchSpy = vi.fn().mockResolvedValue(json(body))
    vi.stubGlobal('fetch', fetchSpy)

    await expect(checkConnection()).resolves.toEqual(body)

    const [url, init] = fetchSpy.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('http://api.test/connection')
    expect(new Headers(init.headers).get('Authorization')).toBeNull()
  })

  it('informa erros HTTP', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 503)))

    await expect(checkConnection()).rejects.toMatchObject({ status: 503 })
  })

  it('recusa um contrato inesperado', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 'unknown' })))

    await expect(checkConnection()).rejects.toThrow('formato inesperado')
  })

  it('identifica falhas de rede', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(checkConnection()).rejects.toMatchObject({ status: 0 })
  })
})
