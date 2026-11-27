const TOKEN_KEY = 'app-access-token'

export type UserRole = 'PCP' | 'OPERADOR'

export interface AuthUser {
  id: string
  name?: string
  email?: string
  /** Papel no sistema; o backend é quem autoriza, aqui serve para montar a interface. */
  role: UserRole
  /** Máquina do operador (null para PCP). */
  machineId: string | null
}

export interface AuthSession {
  token: string
  user: AuthUser
  /** Momento de expiração em milissegundos, quando o token informa `exp`. */
  expiresAt: number | null
}

type Listener = () => void

const listeners = new Set<Listener>()

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

let currentToken = readStoredToken()

function emit() {
  for (const listener of listeners) listener()
}

function decodeBase64Url(value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/**
 * Lê as claims do JWT sem validar a assinatura. A validação é responsabilidade do backend;
 * no navegador as claims servem apenas para exibir dados e antecipar a expiração.
 */
export function decodeSession(token: string): AuthSession | null {
  const [, payload] = token.split('.')
  if (!payload) return null
  try {
    const claims: unknown = JSON.parse(decodeBase64Url(payload))
    if (typeof claims !== 'object' || claims === null) return null
    const record = claims as Record<string, unknown>
    if (typeof record.sub !== 'string' || !record.sub) return null
    return {
      token,
      user: {
        id: record.sub,
        name: typeof record.name === 'string' ? record.name : undefined,
        email: typeof record.email === 'string' ? record.email : undefined,
        role: record.role === 'OPERADOR' ? 'OPERADOR' : 'PCP',
        machineId: typeof record.machine_id === 'string' ? record.machine_id : null,
      },
      expiresAt: typeof record.exp === 'number' ? record.exp * 1000 : null,
    }
  } catch {
    return null
  }
}

export function isSessionActive(
  session: AuthSession | null,
  now = Date.now(),
): session is AuthSession {
  return session !== null && (session.expiresAt === null || session.expiresAt > now)
}

export const authStore = {
  getToken(): string | null {
    return currentToken
  },
  /** Sessão válida no momento da chamada, ou null se ausente, inválida ou expirada. */
  getSession(): AuthSession | null {
    if (!currentToken) return null
    const session = decodeSession(currentToken)
    return isSessionActive(session) ? session : null
  },
  setToken(token: string) {
    if (!decodeSession(token)) throw new Error('O backend retornou um token de acesso inválido.')
    currentToken = token
    try {
      localStorage.setItem(TOKEN_KEY, token)
    } catch {
      // Sem armazenamento disponível, a sessão dura apenas até recarregar a página.
    }
    emit()
  },
  clear() {
    if (currentToken === null) return
    currentToken = null
    try {
      localStorage.removeItem(TOKEN_KEY)
    } catch {
      // Ignorado: não há o que remover.
    }
    emit()
  },
  subscribe(listener: Listener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

export type AuthStore = typeof authStore

// Mantém abas diferentes sincronizadas ao entrar ou sair.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== TOKEN_KEY) return
    currentToken = event.newValue
    emit()
  })
}
