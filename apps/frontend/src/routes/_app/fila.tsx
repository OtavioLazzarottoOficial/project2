import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireRole } from '@/features/auth/require-role'
import { useAuth } from '@/features/auth/use-auth'
import { OperatorQueue } from '@/features/production/components/operator-queue'
import { RegisterProductionDialog } from '@/features/production/components/register-production-dialog'
import type { QueueOrder } from '@/features/production/production-api'
import { queueQuery } from '@/features/production/production-queries'
import { getErrorMessage } from '@/lib/api-client'

export const Route = createFileRoute('/_app/fila')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'OPERADOR'),
  staticData: { title: 'Minha fila' },
  component: OperatorQueuePage,
})

function OperatorQueuePage() {
  const { user } = useAuth()
  const machineId = user?.machineId ?? ''
  // Atualiza a cada minuto: o PCP pode resequenciar enquanto o operador trabalha.
  const queue = useQuery({
    ...queueQuery(machineId),
    enabled: Boolean(machineId),
    refetchInterval: 60_000,
  })
  const [registering, setRegistering] = useState<QueueOrder | null>(null)

  return (
    <>
      <PageHeader
        title={queue.data ? `Fila — ${queue.data.machine.name}` : 'Minha fila'}
        description="Produza na ordem abaixo e aponte as peças ao terminar cada lote."
        actions={
          <Button
            variant="outline"
            onClick={() => void queue.refetch()}
            disabled={queue.isFetching}
          >
            <RefreshCwIcon aria-hidden className={queue.isFetching ? 'animate-spin' : undefined} />
            Atualizar
          </Button>
        }
      />

      {!machineId && (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          Seu usuário não está vinculado a uma máquina. Peça ao PCP para fazer o vínculo.
        </p>
      )}

      {queue.isLoading && <Skeleton className="h-48 w-full" />}

      {queue.isError && (
        <p className="rounded-lg border border-destructive/40 p-6 text-center text-destructive">
          {getErrorMessage(queue.error)}
        </p>
      )}

      {queue.data && queue.data.orders.length === 0 && (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          Nenhuma OP pendente nesta máquina. Aguarde o PCP liberar novas OPs.
        </p>
      )}

      {queue.data && queue.data.orders.length > 0 && (
        <OperatorQueue orders={queue.data.orders} onRegister={setRegistering} />
      )}

      <RegisterProductionDialog order={registering} onClose={() => setRegistering(null)} />
    </>
  )
}
