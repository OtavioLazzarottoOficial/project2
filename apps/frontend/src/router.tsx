import { createRouter } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { NotFound, RouteError, RoutePending } from '@/components/layout/route-states'
import { authStore } from '@/features/auth/auth-store'
import { routeTree } from '@/routeTree.gen'

export function createAppRouter(queryClient: QueryClient) {
  const router = createRouter({
    routeTree,
    context: { auth: authStore, queryClient },
    defaultPreload: 'intent',
    // Os dados ficam no cache do TanStack Query; o router não precisa guardar cópia própria.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
    defaultPendingComponent: RoutePending,
  })

  // Ao entrar, sair ou ter o token recusado, as guardas das rotas são reavaliadas.
  authStore.subscribe(() => {
    void router.invalidate()
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
  interface StaticDataRouteOption {
    /** Título exibido no breadcrumb. */
    title?: string
  }
}
