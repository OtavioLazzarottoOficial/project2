import { MutationCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, getErrorMessage } from '@/lib/api-client'

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: Error
    mutationMeta: {
      /** Desativa o toast automático quando o componente exibe o erro por conta própria. */
      skipErrorToast?: boolean
    }
  }
}

function shouldRetry(failureCount: number, error: Error) {
  // Erros do cliente (4xx) não melhoram com nova tentativa.
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
  return failureCount < 2
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: shouldRetry, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (mutation.meta?.skipErrorToast) return
        toast.error(getErrorMessage(error))
      },
    }),
  })
}
