import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { Loader2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/api-client'

function StateMessage({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-md text-muted-foreground">{description}</p>
      </div>
      {children && <div className="flex gap-2">{children}</div>}
    </div>
  )
}

export function NotFound() {
  return (
    <StateMessage
      title="Página não encontrada"
      description="O endereço acessado não existe ou foi movido."
    >
      <Button asChild>
        <Link to="/">Voltar ao início</Link>
      </Button>
    </StateMessage>
  )
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <StateMessage
      title="Não foi possível carregar esta página"
      description={getErrorMessage(error)}
    >
      <Button
        onClick={() => {
          reset()
          void router.invalidate()
        }}
      >
        Tentar novamente
      </Button>
    </StateMessage>
  )
}

export function RoutePending() {
  return (
    <output className="flex min-h-[50vh] items-center justify-center">
      <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden />
      <span className="sr-only">Carregando…</span>
    </output>
  )
}
