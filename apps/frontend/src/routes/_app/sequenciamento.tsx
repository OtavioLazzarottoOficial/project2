import { formatNumber } from '@repo/shared/format'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { FileSpreadsheetIcon, PrinterIcon, WandSparklesIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireRole } from '@/features/auth/require-role'
import { DailyPlanCards } from '@/features/production/components/daily-plan-cards'
import { DailyPlanTable } from '@/features/production/components/daily-plan-table'
import { MachineSelect } from '@/features/production/components/machine-select'
import { QueueSummary } from '@/features/production/components/queue-summary'
import { QueueTable } from '@/features/production/components/queue-table'
import { ReorganizePanel } from '@/features/production/components/reorganize-panel'
import { RegisterProductionDialog } from '@/features/production/components/register-production-dialog'
import type { QueueOrder } from '@/features/production/production-api'
import {
  machinesQuery,
  queueQuery,
  useSequenceMachine,
} from '@/features/production/production-queries'
import { getErrorMessage } from '@/lib/api-client'

export const Route = createFileRoute('/_app/sequenciamento')({
  validateSearch: z.object({
    maquina: z.string().optional().catch(undefined),
    /** cards = um card por dia (abre modal); plano = tabela por dia (capacidade); entrega = por data de entrega (PDF). */
    visao: z.enum(['cards', 'plano', 'entrega']).optional().catch(undefined),
    /** entrega = cada OP no dia da entrega, como o PDF (padrão); cheio = enche cada dia, o quanto antes. */
    distribuicao: z.enum(['entrega', 'cheio']).optional().catch(undefined),
  }),
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Sequenciamento' },
  component: SequencingPage,
})

function SequencingPage() {
  const { maquina, visao = 'cards', distribuicao = 'entrega' } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: machines } = useQuery(machinesQuery())
  const machineId = maquina ?? machines?.[0]?.id
  const queue = useQuery({ ...queueQuery(machineId ?? ''), enabled: Boolean(machineId) })
  const sequence = useSequenceMachine()
  const [registering, setRegistering] = useState<QueueOrder | null>(null)

  // Com uma única máquina (ou nenhuma escolhida), fixa a primeira na URL.
  useEffect(() => {
    if (!maquina && machineId) {
      void navigate({ search: (prev) => ({ ...prev, maquina: machineId }), replace: true })
    }
  }, [maquina, machineId, navigate])

  function runAutoSequence() {
    if (!machineId) {
      return
    }

    sequence.mutate(machineId, {
      onSuccess: ({ orders }) =>
        toast.success(
          `Fila resequenciada: ${orders.length} OPs por entrega, liberação e componente.`,
        ),
    })
  }

  const orders = queue.data?.orders ?? []

  return (
    <>
      <PageHeader
        title="Sequenciamento"
        description="Ordem de execução das OPs com saldo em cada máquina. O plano diário distribui a fila pelos dias úteis conforme a capacidade; a visão por entrega segue o mapa do ERP."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/importar">
                <FileSpreadsheetIcon aria-hidden />
                Importar OPs
              </Link>
            </Button>
            <Button variant="outline" asChild disabled={!machineId}>
              <Link to="/mapa" search={{ maquina: machineId }}>
                <PrinterIcon aria-hidden />
                Mapa
              </Link>
            </Button>
            <Button
              onClick={runAutoSequence}
              disabled={!machineId || orders.length === 0 || sequence.isPending}
              title="Ordena por data de entrega, depois OPs liberadas, agrupando componentes iguais para reduzir setup. Substitui a ordem manual."
            >
              <WandSparklesIcon aria-hidden />
              {sequence.isPending ? 'Sequenciando…' : 'Sequenciar automaticamente'}
            </Button>
          </>
        }
      />

      <MachineSelect
        value={machineId}
        onChange={(id) => void navigate({ search: (prev) => ({ ...prev, maquina: id }) })}
      />

      {machines && machines.length === 0 && (
        <EmptyState
          title="Nenhuma OP importada ainda"
          text="Importe o Mapa de Sequenciamento em PDF do ERP para criar as máquinas e as OPs."
          action={
            <Button asChild>
              <Link to="/importar">Importar OPs</Link>
            </Button>
          }
        />
      )}

      {queue.isLoading && <Skeleton className="h-64 w-full" />}

      {queue.isError && (
        <EmptyState
          title="Não foi possível carregar a fila"
          text={getErrorMessage(queue.error)}
          action={<Button onClick={() => void queue.refetch()}>Tentar novamente</Button>}
        />
      )}

      {queue.data && orders.length === 0 && (
        <EmptyState
          title="Fila vazia"
          text="Todas as OPs desta máquina estão concluídas. Importe novas OPs para continuar."
        />
      )}

      {queue.data && orders.length > 0 && (
        <>
          <QueueSummary orders={orders} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <fieldset className="inline-flex rounded-lg border bg-muted p-0.5">
              <legend className="sr-only">Visão da fila</legend>
              {(
                [
                  ['cards', 'Cards por dia'],
                  ['plano', 'Plano diário (capacidade)'],
                  ['entrega', 'Por data de entrega (PDF)'],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  aria-pressed={visao === value}
                  size="sm"
                  variant={visao === value ? 'default' : 'ghost'}
                  onClick={() =>
                    void navigate({ search: (prev) => ({ ...prev, visao: value }), replace: true })
                  }
                >
                  {label}
                </Button>
              ))}
            </fieldset>
            {visao !== 'entrega' && (
              <fieldset className="inline-flex rounded-lg border bg-muted p-0.5">
                <legend className="sr-only">Distribuição do plano</legend>
                {(
                  [
                    ['entrega', 'No dia da entrega (PDF)'],
                    ['cheio', 'Dias cheios'],
                  ] as const
                ).map(([value, label]) => (
                  <Button
                    key={value}
                    aria-pressed={distribuicao === value}
                    size="sm"
                    variant={distribuicao === value ? 'default' : 'ghost'}
                    title={
                      value === 'entrega'
                        ? 'Cada OP no dia da entrega, como o Mapa de Sequenciamento do ERP; só adianta o que não cabe no dia.'
                        : 'Enche cada dia o quanto antes (dias inteiros de trabalho e dias livres no fim), para comparar com o PDF.'
                    }
                    onClick={() =>
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          distribuicao: value === 'entrega' ? undefined : value,
                        }),
                        replace: true,
                      })
                    }
                  >
                    {label}
                  </Button>
                ))}
              </fieldset>
            )}
            {visao !== 'entrega' && (
              <p className="text-xs text-muted-foreground">
                {formatNumber(queue.data.capacity.daily_hours, 1)} h por dia ×{' '}
                {formatNumber(queue.data.capacity.efficiency * 100, 0)}% de produtividade ={' '}
                <span className="font-medium text-foreground">
                  {formatNumber(queue.data.capacity.daily_seconds / 3600)} h úteis
                </span>{' '}
                por dia, de segunda a sexta, a partir de hoje.
              </p>
            )}
          </div>

          {visao !== 'entrega' && (
            <ReorganizePanel orders={orders} referenceDate={queue.data.reference_date} />
          )}

          {visao === 'cards' ? (
            <DailyPlanCards
              orders={orders}
              referenceDate={queue.data.reference_date}
              capacity={queue.data.capacity}
              mode={distribuicao}
              machineName={machines?.find((machine) => machine.id === machineId)?.name}
              onRegister={setRegistering}
            />
          ) : visao === 'plano' ? (
            <DailyPlanTable
              orders={orders}
              referenceDate={queue.data.reference_date}
              capacity={queue.data.capacity}
              mode={distribuicao}
              onRegister={setRegistering}
            />
          ) : (
            <QueueTable orders={orders} onRegister={setRegistering} />
          )}
        </>
      )}

      <RegisterProductionDialog order={registering} onClose={() => setRegistering(null)} />
    </>
  )
}

function EmptyState({
  title,
  text,
  action,
}: {
  title: string
  text: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
      <p className="font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{text}</p>
      {action}
    </div>
  )
}
