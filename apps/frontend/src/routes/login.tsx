import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router'
import { LayoutGridIcon } from 'lucide-react'
import { z } from 'zod'
import { ModeToggle } from '@/components/mode-toggle'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { env } from '@/env'
import { authStore } from '@/features/auth/auth-store'
import { LoginForm } from '@/features/auth/login-form'
import { safeRedirect } from '@/lib/safe-redirect'

const searchSchema = z.object({
  redirect: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/login')({
  validateSearch: searchSchema,
  beforeLoad: ({ context, search }) => {
    if (context.auth.getSession()) throw redirect({ href: safeRedirect(search.redirect) })
  },
  head: () => ({ meta: [{ title: `Entrar · ${env.VITE_APP_NAME}` }] }),
  component: LoginPage,
})

function LoginPage() {
  const router = useRouter()
  const search = Route.useSearch()

  async function handleSuccess(token: string) {
    authStore.setToken(token)
    await router.navigate({ href: safeRedirect(search.redirect), replace: true })
  }

  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-4 md:p-10">
      <div className="absolute top-4 right-4">
        <ModeToggle />
      </div>
      <div className="flex items-center gap-2 font-semibold">
        <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <LayoutGridIcon className="size-4" aria-hidden />
        </div>
        {env.VITE_APP_NAME}
      </div>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Entrar</CardTitle>
          <CardDescription>Use seu e-mail e senha para acessar.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm onSuccess={handleSuccess} />
        </CardContent>
      </Card>
      <Link
        to="/connection"
        className="text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        Testar conexão com a API
      </Link>
    </main>
  )
}
