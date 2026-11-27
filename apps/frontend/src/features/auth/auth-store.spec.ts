import { afterEach, describe, expect, it, vi } from 'vitest'
import { authStore, decodeSession, isSessionActive } from '@/features/auth/auth-store'
import { makeTestToken } from '@/test/jwt'

afterEach(() => {
  authStore.clear()
})

describe('authStore', () => {
  it('lê as claims do token', () => {
    const session = decodeSession(
      makeTestToken({
        name: 'Ana Souza',
        email: 'ana@exemplo.com',
        role: 'OPERADOR',
        machine_id: 'maquina-1',
        exp: 2_000_000_000,
      }),
    )
    expect(session?.user).toEqual({
      id: '9b2f1c1e-1f7e-4d6b-9a57-0c1f7d2b8e11',
      name: 'Ana Souza',
      email: 'ana@exemplo.com',
      role: 'OPERADOR',
      machineId: 'maquina-1',
    })
    expect(session?.expiresAt).toBe(2_000_000_000_000)
  })

  it('assume PCP sem máquina quando o token não informa papel', () => {
    const session = decodeSession(makeTestToken())
    expect(session?.user).toMatchObject({ role: 'PCP', machineId: null })
  })

  it('recusa tokens sem sub ou malformados', () => {
    expect(decodeSession('invalido')).toBeNull()
    expect(decodeSession(makeTestToken({ sub: '' }))).toBeNull()
    expect(() => authStore.setToken('invalido')).toThrow('token de acesso inválido')
  })

  it('considera expirada a sessão com exp no passado', () => {
    const session = decodeSession(makeTestToken({ exp: 1000 }))
    expect(isSessionActive(session)).toBe(false)
    authStore.setToken(makeTestToken({ exp: 1000 }))
    expect(authStore.getSession()).toBeNull()
  })

  it('persiste, notifica e limpa a sessão', () => {
    const listener = vi.fn()
    const unsubscribe = authStore.subscribe(listener)
    const token = makeTestToken()

    authStore.setToken(token)
    expect(localStorage.getItem('app-access-token')).toBe(token)
    expect(authStore.getSession()?.token).toBe(token)

    authStore.clear()
    expect(localStorage.getItem('app-access-token')).toBeNull()
    expect(authStore.getSession()).toBeNull()
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
  })
})
