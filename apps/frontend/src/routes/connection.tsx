import { useMutation } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeftIcon, Loader2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { env } from '@/env'
import { checkConnection } from '@/features/connection/connection-api'
import { getErrorMessage } from '@/lib/api-client'

// Página pública: funciona antes de existir login no backend.
export const Route = createFileRoute('/connection')({
  staticData: { title: 'Diagnóstico' },
  head: () => ({ meta: [{ title: `Diagnóstico · ${env.VITE_APP_NAME}` }] }),
  component: ConnectionPage,
})

function ConnectionPage() {
  const check = useMutation({ mutationFn: checkConnection, meta: { skipErrorToast: true } })

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-xl">Teste de conexão</CardTitle>
          <CardDescription className="break-all">API: {env.VITE_API_URL}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Confira se esta aplicação consegue chamar a API e ler a resposta (CORS incluído).
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={check.isPending} onClick={() => check.mutate()}>
              {check.isPending && <Loader2Icon className="animate-spin" aria-hidden />}
              {check.isPending ? 'Testando…' : 'Testar conexão'}
            </Button>
            <Button variant="ghost" asChild>
              <Link to="/">
                <ArrowLeftIcon aria-hidden />
                Voltar
              </Link>
            </Button>
          </div>
          <div aria-live="polite" className="text-sm">
            {check.isSuccess && (
              <p className="text-green-700 dark:text-green-400">
                <strong>Conexão funcionando.</strong> {check.data.message}
              </p>
            )}
            {check.isError && (
              <p role="alert" className="text-destructive">
                <strong>Falha na conexão.</strong> {getErrorMessage(check.error)}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
