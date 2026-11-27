import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { authStore, decodeSession, isSessionActive } from '@/features/auth/auth-store'

export function useAuth() {
  const token = useSyncExternalStore(authStore.subscribe, authStore.getToken, authStore.getToken)
  const queryClient = useQueryClient()

  const session = useMemo(() => {
    const decoded = token ? decodeSession(token) : null
    return isSessionActive(decoded) ? decoded : null
  }, [token])

  const signOut = useCallback(() => {
    authStore.clear()
    // Remove dados em cache do usuário anterior.
    queryClient.clear()
  }, [queryClient])

  return {
    session,
    user: session?.user ?? null,
    isAuthenticated: session !== null,
    signIn: authStore.setToken,
    signOut,
  }
}
