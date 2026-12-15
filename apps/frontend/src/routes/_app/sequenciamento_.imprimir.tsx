import { useQueries, useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { formatCalendarDate } from '@repo/shared/format'
import { ArrowLeftIcon, CheckIcon, PrinterIcon } from 'lucide-react'
import { useId } from 'react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { requireRole } from '@/features/auth/require-role'
import {
  MultiMachinePrintView,
  SequencePrintView,
} from '@/features/production/components/sequence-print-view'
import { weekdayName } from '@/features/production/plan-format'
import { machinesQuery, queueQuery } from '@/features/production/production-queries'
import {
  buildSequencePrint,
  plannedDays,
  type MachineSequence,
} from '@/features/production/sequence-print'
import { getErrorMessage } from '@/lib/api-client'

const ALL_DAYS = 'todos'

export const Route = createFileRoute('/_app/sequenciamento_/imprimir')({
  validateSearch: z.object({
    /** Máquina vinda da tela de Sequenciamento. */
    maquina: z.string().optional().catch(undefined),
    /** Máquinas escolhidas aqui (uma ou várias). */
    maquinas: z.array(z.string()).optional().catch(undefined),
    dia: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .catch(undefined),
  }),
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Imprimir sequenciamento' },
  component: PrintSequencePage,
})

/**
 * Prévia da folha do sequenciamento e impressão. Uma máquina: a folha dela, dia
 * a dia. Várias máquinas (ou um dia escolhido): cada dia com o bloco de cada máquina.
 */
function PrintSequencePage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const dayId = useId()
  const { data: machines = [] } = useQuery(machinesQuery())
  const requested = search.maquinas?.length
    ? search.maquinas
    : [search.maquina ?? machines[0]?.id].filter((id): id is string => Boolean(id))
  // Na ordem do cadastro, para a folha sair sempre igual.
  const selected = machines.length
    ? machines.map((machine) => machine.id).filter((id) => requested.includes(id))
    : requested
  const queues = useQueries({
    queries: selected.map((id) => queueQuery(id)),
  })
  const loading = queues.some((queue) => queue.isLoading)
  const error = queues.find((queue) => queue.isError)?.error
  const sequences: MachineSequence[] = queues.flatMap((queue, index) =>
    queue.data
      ? [
          {
            id: selected[index],
            name: queue.data.machine.name,
            capacity_seconds: queue.data.capacity.daily_seconds,
            reference_date: queue.data.reference_date,
            sections: buildSequencePrint(
              queue.data.orders,
              queue.data.reference_date,
              queue.data.capacity.daily_seconds,
            ),
          },
        ]
      : [],
  )
  const ready = selected.length > 0 && !loading && !error && sequences.length === selected.length
  const days = plannedDays(sequences)
  const single = selected.length === 1 && !search.dia ? queues[0]?.data : undefined

  function toggleMachine(id: string) {
    const next = selected.includes(id)
      ? selected.filter((selectedId) => selectedId !== id)
      : [...selected, id]
    if (next.length === 0) return
    void navigate({
      search: (prev) => ({ ...prev, maquina: undefined, maquinas: next }),
      replace: true,
    })
  }

  return (
    <div className="grid gap-4">
      <div data-print="hide" className="grid gap-3 rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" asChild>
            <Link to="/sequenciamento" search={{ maquina: selected[0] }}>
              <ArrowLeftIcon aria-hidden />
              Voltar
            </Link>
          </Button>
          <Button onClick={() => window.print()} disabled={!ready}>
            <PrinterIcon aria-hidden />
            Imprimir
          </Button>
        </div>

        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Máquinas</legend>
          <div className="flex flex-wrap gap-2">
            {machines.map((machine) => {
              const active = selected.includes(machine.id)

              return (
                <Button
                  key={machine.id}
                  type="button"
                  size="sm"
                  variant={active ? 'default' : 'outline'}
                  aria-pressed={active}
                  onClick={() => toggleMachine(machine.id)}
                >
                  {active && <CheckIcon aria-hidden />}
                  {machine.name}
                </Button>
              )
            })}
          </div>
        </fieldset>

        <div className="flex min-w-64 flex-col gap-1.5 self-start">
          <Label htmlFor={dayId}>Dia</Label>
          <Select
            value={search.dia ?? ALL_DAYS}
            onValueChange={(value) =>
              void navigate({
                search: (prev) => ({ ...prev, dia: value === ALL_DAYS ? undefined : value }),
                replace: true,
              })
            }
          >
            <SelectTrigger id={dayId} className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_DAYS}>Todos os dias</SelectItem>
              {[...new Set([...days, ...(search.dia ? [search.dia] : [])])].sort().map((date) => (
                <SelectItem key={date} value={date}>
                  {weekdayName(date)} {formatCalendarDate(date)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading && <Skeleton className="h-96 w-full" />}

      {error && (
        <p className="rounded-lg border border-destructive/40 p-6 text-center text-destructive">
          {getErrorMessage(error)}
        </p>
      )}

      {ready && (
        <div className="overflow-x-auto rounded-lg bg-muted p-4 print:overflow-visible print:bg-transparent print:p-0">
          {single ? (
            <SequencePrintView
              orders={single.orders}
              referenceDate={single.reference_date}
              capacitySeconds={single.capacity.daily_seconds}
              machineName={single.machine.name}
            />
          ) : (
            <MultiMachinePrintView machines={sequences} day={search.dia} />
          )}
        </div>
      )}
    </div>
  )
}
