import { useQueries, useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { FileSpreadsheetIcon, LayoutGridIcon, Table2Icon } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireRole } from '@/features/auth/require-role'
import { LotConferenceView } from '@/features/production/components/lot-conference-view'
import { LotScheduleImport } from '@/features/production/components/lot-schedule-import'
import { LotSheetView } from '@/features/production/components/lot-sheet-view'
import { buildLotConference, type MachineQueue } from '@/features/production/lot-conference'
import { lotExtrasQuery, lotSchedulesQuery } from '@/features/production/lot-schedules-api'
import { machinesQuery, queueQuery } from '@/features/production/production-queries'
import { getErrorMessage } from '@/lib/api-client'

export const Route = createFileRoute('/_app/lotes')({
  validateSearch: z.object({
    /** cards = conferência em cards (padrão); planilha = igual à planilha de lotes. */
    visao: z.enum(['cards', 'planilha']).optional().catch(undefined),
  }),
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Conferência de lotes' },
  component: LotsPage,
})

function LotsPage() {
  const { visao = 'cards' } = Route.useSearch()
  const navigate = Route.useNavigate()
  const schedules = useQuery(lotSchedulesQuery())
  const extras = useQuery(lotExtrasQuery())
  const machines = useQuery(machinesQuery())
  const queues = useQueries({
    queries: (machines.data ?? []).map((machine) => queueQuery(machine.id)),
  })
  const [showImport, setShowImport] = useState(false)

  const loading =
    schedules.isLoading || machines.isLoading || queues.some((query) => query.isLoading)
  const error = schedules.error ?? machines.error ?? queues.find((query) => query.error)?.error
  const machineQueues: MachineQueue[] = (machines.data ?? []).flatMap((machine, index) => {
    const data = queues[index]?.data

    return data
      ? [
          {
            machine,
            orders: data.orders,
            reference_date: data.reference_date,
            capacity: data.capacity,
          },
        ]
      : []
  })
  const items =
    schedules.data && !loading
      ? buildLotConference(schedules.data, machineQueues, extras.data)
      : []
  const lines = [...new Set((schedules.data ?? []).map((schedule) => schedule.line))]
  const empty = schedules.data?.length === 0

  return (
    <>
      <PageHeader
        title="Conferência de lotes"
        description="Compara a data em que cada lote tem que sair da usinagem (coluna Usi da planilha de lotes) com o dia em que o sequenciamento termina o lote em todas as máquinas."
        actions={
          !empty && (
            <Button variant="outline" onClick={() => setShowImport(!showImport)}>
              <FileSpreadsheetIcon aria-hidden />
              {showImport ? 'Fechar importação' : 'Importar planilha'}
            </Button>
          )
        }
      />

      {(empty || showImport) && <LotScheduleImport lines={lines} />}

      {loading && <Skeleton className="h-64 w-full" />}

      {error && !loading && (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm">
          <p className="font-medium">Não foi possível carregar a conferência</p>
          <p className="text-muted-foreground">{getErrorMessage(error)}</p>
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          <fieldset className="inline-flex w-fit rounded-lg border bg-muted p-0.5">
            <legend className="sr-only">Visão da conferência</legend>
            {(
              [
                ['cards', 'Cards', LayoutGridIcon],
                ['planilha', 'Planilha', Table2Icon],
              ] as const
            ).map(([value, label, Icon]) => (
              <Button
                key={value}
                size="sm"
                aria-pressed={visao === value}
                variant={visao === value ? 'default' : 'ghost'}
                onClick={() =>
                  void navigate({
                    search: { visao: value === 'cards' ? undefined : value },
                    replace: true,
                  })
                }
              >
                <Icon aria-hidden />
                {label}
              </Button>
            ))}
          </fieldset>

          {visao === 'planilha' ? (
            <LotSheetView items={items} />
          ) : (
            <LotConferenceView items={items} />
          )}
        </>
      )}
    </>
  )
}
