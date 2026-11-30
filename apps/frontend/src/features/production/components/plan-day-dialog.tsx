import { formatCalendarDate } from '@repo/shared/format'
import { CalendarClockIcon, CalendarDaysIcon, TriangleAlertIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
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
import { getErrorMessage } from '@/lib/api-client'
import { dayWarnings } from '../plan-day-warnings'
import { weekdayName } from '../plan-format'
import type { ProductionOrder } from '../production-api'
import { usePlanOrderDay } from '../production-queries'
import { useLotDeadlines } from '../use-lot-deadlines'

const short = (date: string) => formatCalendarDate(date).slice(0, 5)

/** Prazo da usinagem do lote da OP na conferência de lotes (null se não houver). */
function useLotDeadline(lot: string) {
  return useLotDeadlines().get(lot) ?? null
}

/**
 * Botão "Dia": escolhe em que dia a OP será feita (ajuste manual do PCP),
 * mesmo fora da entrega ou do prazo do lote, com aviso.
 */
export function PlanDayButton({
  order,
  currentDate,
  referenceDate,
}: {
  order: ProductionOrder
  /** Dia em que a OP está hoje no plano. */
  currentDate: string
  referenceDate: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        aria-label={`Mudar o dia da OP ${order.number}`}
        title="Fazer em outro dia"
      >
        <CalendarDaysIcon aria-hidden />
        Dia
      </Button>
      {open && (
        <PlanDayDialog
          order={order}
          currentDate={currentDate}
          referenceDate={referenceDate}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

function PlanDayDialog({
  order,
  currentDate,
  referenceDate,
  onClose,
}: {
  order: ProductionOrder
  currentDate: string
  referenceDate: string
  onClose: () => void
}) {
  const inputId = useId()
  const [date, setDate] = useState(
    order.planned_date ?? (currentDate < referenceDate ? referenceDate : currentDate),
  )
  const lotDeadline = useLotDeadline(order.lot)
  const plan = usePlanOrderDay()
  const warnings = date ? dayWarnings(date, order, lotDeadline) : []
  const blocked =
    !date || date < referenceDate || warnings.some((warning) => warning.tone === 'error')

  function save(plannedDate: string | null) {
    plan.mutate(
      { orderId: order.id, plannedDate },
      {
        onSuccess: () => {
          toast.success(
            plannedDate
              ? `OP ${order.number} vai ser feita em ${weekdayName(plannedDate)}, ${short(plannedDate)}.`
              : `OP ${order.number} voltou para o dia automático (pela entrega).`,
          )
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()

            if (!blocked) save(date)
          }}
        >
          <DialogHeader>
            <DialogTitle>Fazer em outro dia — OP {order.number}</DialogTitle>
            <DialogDescription>
              {order.component} · Lote {order.lot} · Entrega {formatCalendarDate(order.due_date)}
              {lotDeadline && ` · Prazo do lote (Usi) ${formatCalendarDate(lotDeadline)}`}
            </DialogDescription>
          </DialogHeader>

          <p className="text-sm text-muted-foreground">
            Hoje no plano: {weekdayName(currentDate)}, {formatCalendarDate(currentDate)}
            {order.planned_date ? ' (dia escolhido manualmente).' : ' (automático, pela entrega).'}
          </p>

          <div className="grid gap-1.5">
            <Label htmlFor={inputId}>Novo dia</Label>
            <Input
              id={inputId}
              type="date"
              min={referenceDate}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="h-11 w-fit"
            />
            {date && date < referenceDate && (
              <p className="text-sm text-destructive">Escolha hoje ou um dia futuro.</p>
            )}
          </div>

          {warnings.length > 0 && (
            <ul className="grid gap-2" aria-live="polite">
              {warnings.map((warning) => (
                <li
                  key={warning.text}
                  className={
                    warning.tone === 'warning'
                      ? 'flex gap-2 rounded-md bg-amber-50 p-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      : 'flex gap-2 rounded-md bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-400'
                  }
                >
                  <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {warning.text}
                </li>
              ))}
            </ul>
          )}

          {!lotDeadline && (
            <p className="text-xs text-muted-foreground">
              O lote {order.lot} não tem prazo de usinagem na conferência de lotes.
            </p>
          )}

          {plan.error && <p className="text-sm text-destructive">{getErrorMessage(plan.error)}</p>}

          <DialogFooter className="gap-2 sm:justify-between">
            {order.planned_date ? (
              <Button
                type="button"
                variant="ghost"
                disabled={plan.isPending}
                onClick={() => save(null)}
              >
                Voltar ao automático
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={blocked || plan.isPending}>
                {plan.isPending ? 'Salvando…' : date ? `Mover para ${short(date)}` : 'Mover'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Selos da OP com dia escolhido: indica o ajuste e se passa do prazo do lote. */
export function PlannedDayBadges({ order }: { order: ProductionOrder }) {
  const lotDeadline = useLotDeadline(order.lot)

  if (!order.planned_date) {
    return null
  }

  const pastLot = lotDeadline !== null && order.planned_date > lotDeadline

  return (
    <>
      <Badge
        variant="outline"
        className="gap-1 border-violet-300 text-violet-800 dark:border-violet-800 dark:text-violet-300"
        title="Dia escolhido manualmente pelo PCP. Reimportar não altera; use “Dia” → “Voltar ao automático” para desfazer."
      >
        <CalendarClockIcon className="size-3" aria-hidden />
        Dia escolhido {short(order.planned_date)}
      </Badge>
      {pastLot && (
        <Badge variant="destructive" className="gap-1">
          <TriangleAlertIcon className="size-3" aria-hidden />
          Passa do prazo do lote ({short(lotDeadline)})
        </Badge>
      )}
    </>
  )
}
