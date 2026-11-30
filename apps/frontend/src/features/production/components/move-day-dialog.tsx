import { formatCalendarDate, formatClock, formatNumber } from '@repo/shared/format'
import { CalendarRangeIcon, TriangleAlertIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { getErrorMessage } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import type { PlanDayView, PlanRow } from '../daily-plan'
import { dayWarnings } from '../plan-day-warnings'
import { weekdayName } from '../plan-format'
import { usePlanOrderDays } from '../production-queries'
import { useLotDeadlines } from '../use-lot-deadlines'

const short = (date: string) => formatCalendarDate(date).slice(0, 5)

/** Uma linha por OP do dia (a OP que continua de outro dia aparece uma vez). */
function uniqueRows(day: PlanDayView) {
  const seen = new Set<string>()

  return day.rows.filter((row) => {
    if (seen.has(row.order.id)) return false

    seen.add(row.order.id)

    return true
  })
}

interface MoveDayProps {
  day: PlanDayView
  referenceDate: string
  isLateDay: boolean
}

/** Botão "Mover para outro dia": leva várias OPs do dia para o dia escolhido. */
export function MoveDayButton(props: MoveDayProps) {
  const [open, setOpen] = useState(false)

  if (props.day.rows.length === 0) return null

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={(event) => {
          event.stopPropagation()
          setOpen(true)
        }}
        title="Escolher OPs deste dia e levar para outro dia"
      >
        <CalendarRangeIcon aria-hidden />
        Mover para outro dia
      </Button>
      {open && <MoveDayDialog {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

function MoveDayDialog({
  day,
  referenceDate,
  isLateDay,
  onClose,
}: MoveDayProps & { onClose: () => void }) {
  const dateId = useId()
  const rows = uniqueRows(day)
  // Nos atrasados, já vem tudo marcado: o normal é levar todos para a semana.
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(isLateDay ? rows.map((row) => row.order.id) : []),
  )
  const [date, setDate] = useState('')
  const deadlines = useLotDeadlines()
  const plan = usePlanOrderDays()
  const chosen = rows.filter((row) => selected.has(row.order.id))
  const warningsFor = (row: PlanRow) =>
    date ? dayWarnings(date, row.order, deadlines.get(row.order.lot) ?? null) : []
  const blockingError = date ? dayWarnings(date, { due_date: '9999-12-31', lot: '' }, null) : []
  const invalidDate = !date || date < referenceDate || blockingError.length > 0
  const pastLot = chosen.filter((row) =>
    warningsFor(row).some((warning) => warning.tone === 'danger'),
  )
  const pastDue = chosen.filter((row) =>
    warningsFor(row).some((warning) => warning.tone === 'warning'),
  )
  const hours = chosen.reduce(
    (total, row) => total + row.order.effective_setup_seconds + row.order.production_seconds,
    0,
  )

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current)

      if (next.has(id)) next.delete(id)
      else next.add(id)

      return next
    })
  }

  function hold() {
    plan.mutate(
      chosen.map((row) => ({ order_id: row.order.id, planned_date: null, on_hold: true })),
      {
        onSuccess: () => {
          toast.success(`${chosen.length} OP(s) no card Para reorganizar.`)
          onClose()
        },
      },
    )
  }

  function save(plannedDate: string | null) {
    plan.mutate(
      chosen.map((row) => ({ order_id: row.order.id, planned_date: plannedDate })),
      {
        onSuccess: () => {
          toast.success(
            plannedDate
              ? `${chosen.length} OP(s) levada(s) para ${weekdayName(plannedDate)}, ${short(plannedDate)}.`
              : `${chosen.length} OP(s) voltaram para o dia automático (pela entrega).`,
          )
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="flex max-h-[90vh] flex-col sm:max-w-4xl"
        onClick={(event) => event.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>
            Mover OPs de {weekdayName(day.date)}, {formatCalendarDate(day.date)}
          </DialogTitle>
          <DialogDescription>
            Marque as OPs e escolha o dia. Elas começam exatamente nesse dia; o que não couber
            continua no dia seguinte. As outras OPs se ajustam em volta.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor={dateId}>Levar para o dia</Label>
            <Input
              id={dateId}
              type="date"
              min={referenceDate}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="h-10 w-fit"
            />
          </div>
          <div className="flex gap-2 pb-0.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set(rows.map((row) => row.order.id)))}
            >
              Marcar todas
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Desmarcar
            </Button>
          </div>
        </div>

        <div className="min-h-0 overflow-y-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <span className="sr-only">Selecionar</span>
                </TableHead>
                <TableHead>OP</TableHead>
                <TableHead>Lote</TableHead>
                <TableHead>Componente</TableHead>
                <TableHead>Entrega</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
                <TableHead className="text-right">Tempo</TableHead>
                <TableHead>Aviso</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const { order } = row
                const checked = selected.has(order.id)
                const warnings = checked ? warningsFor(row) : []

                return (
                  <TableRow
                    key={order.id}
                    className={cn('cursor-pointer', checked && 'bg-primary/5')}
                    onClick={() => toggle(order.id)}
                  >
                    <TableCell>
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={checked}
                        onChange={() => toggle(order.id)}
                        onClick={(event) => event.stopPropagation()}
                        aria-label={`Selecionar OP ${order.number}`}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {order.number}
                      {order.planned_date && (
                        <span className="ml-1 font-sans text-[10px] text-violet-700 dark:text-violet-300">
                          (dia {short(order.planned_date)})
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">{order.lot}</TableCell>
                    <TableCell className="max-w-56 truncate" title={order.component}>
                      {order.component}
                    </TableCell>
                    <TableCell className="tabular-nums">{short(order.due_date)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(order.balance_qty, 0)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatClock(order.effective_setup_seconds + order.production_seconds)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {warnings.some((warning) => warning.tone === 'danger') ? (
                        <span className="font-medium text-red-700 dark:text-red-400">
                          Passa do prazo do lote
                        </span>
                      ) : warnings.some((warning) => warning.tone === 'warning') ? (
                        <span className="text-amber-700 dark:text-amber-400">
                          Depois da entrega
                        </span>
                      ) : null}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>

        <div className="grid gap-1.5 text-sm" aria-live="polite">
          <p className="text-muted-foreground">
            {chosen.length} OP(s) marcada(s) · {formatClock(hours)} de produção
          </p>
          {date && date < referenceDate && (
            <p className="text-destructive">Escolha hoje ou um dia futuro.</p>
          )}
          {blockingError.map((warning) => (
            <p key={warning.text} className="text-destructive">
              {warning.text}
            </p>
          ))}
          {pastLot.length > 0 && (
            <p className="flex gap-2 rounded-md bg-red-50 p-2 text-red-700 dark:bg-red-950/40 dark:text-red-400">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {pastLot.length} OP(s) passam do prazo de usinagem do lote na conferência de lotes
              (lotes {[...new Set(pastLot.map((row) => row.order.lot))].join(', ')}).
            </p>
          )}
          {pastDue.length > 0 && (
            <p className="flex gap-2 rounded-md bg-amber-50 p-2 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {pastDue.length} OP(s) ficam depois da data de entrega.
            </p>
          )}
          {plan.error && <p className="text-destructive">{getErrorMessage(plan.error)}</p>}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={
              plan.isPending || chosen.length === 0 || !chosen.some((row) => row.order.planned_date)
            }
            onClick={() => save(null)}
            title="Tira o dia escolhido das OPs marcadas"
          >
            Voltar ao automático
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={plan.isPending || chosen.length === 0}
              onClick={hold}
              title="Tira as marcadas dos dias e guarda no card Para reorganizar"
            >
              Mandar para reorganizar
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              disabled={invalidDate || chosen.length === 0 || plan.isPending}
              onClick={() => save(date)}
            >
              {plan.isPending
                ? 'Salvando…'
                : date && !invalidDate
                  ? `Levar ${chosen.length} OP(s) para ${short(date)}`
                  : 'Escolha o dia'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
