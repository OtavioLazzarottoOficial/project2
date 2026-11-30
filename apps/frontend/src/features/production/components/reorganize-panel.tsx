import { formatCalendarDate, formatClock, formatDuration, formatNumber } from '@repo/shared/format'
import { isWorkday } from '@repo/shared/week'
import { GripVerticalIcon, InboxIcon, Undo2Icon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import {
  daysBetween,
  daysLabel,
  getDraggedOrders,
  isOrdersDrag,
  setDraggedOrders,
} from '../drag-orders'
import { weekdayName } from '../plan-format'
import type { QueueOrder } from '../production-api'
import { usePlanOrderDays } from '../production-queries'

const short = (date: string) => formatCalendarDate(date).slice(0, 5)
const workOf = (order: QueueOrder) => order.effective_setup_seconds + order.production_seconds

/**
 * Card "Para reorganizar": OPs separadas pelo PCP (ex.: atrasos) fora dos dias
 * do plano. Arraste cada uma (ou as marcadas) para um dia da semana, ou escolha
 * o dia abaixo. Também recebe OPs e cards de atraso arrastados para cá.
 */
export function ReorganizePanel({
  orders,
  referenceDate,
}: {
  orders: QueueOrder[]
  referenceDate: string
}) {
  const held = orders.filter((order) => order.on_hold && order.balance_qty > 0)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [date, setDate] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const dateId = useId()
  const plan = usePlanOrderDays()
  const chosen = held.filter((order) => selected.has(order.id))
  const total = held.reduce((sum, order) => sum + workOf(order), 0)
  const validDate = Boolean(date) && date >= referenceDate && isWorkday(date)

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current)

      if (next.has(id)) next.delete(id)
      else next.add(id)

      return next
    })
  }

  function send(ids: string[], plannedDate: string | null) {
    plan.mutate(
      ids.map((id) => ({ order_id: id, planned_date: plannedDate })),
      {
        onSuccess: () => {
          toast.success(
            plannedDate
              ? `${ids.length} OP(s) levada(s) para ${weekdayName(plannedDate)}, ${short(plannedDate)}.`
              : `${ids.length} OP(s) devolvida(s) ao dia automático.`,
          )
          setSelected(new Set())
        },
      },
    )
  }

  function hold(ids: string[]) {
    const fresh = ids.filter((id) => !held.some((order) => order.id === id))

    if (fresh.length === 0) return

    plan.mutate(
      fresh.map((id) => ({ order_id: id, planned_date: null, on_hold: true })),
      { onSuccess: () => toast.success(`${fresh.length} OP(s) no card Para reorganizar.`) },
    )
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrastar é atalho; o mesmo se faz pelo seletor de dia
    <section
      aria-label="Para reorganizar"
      onDragOver={(event) => {
        if (!isOrdersDrag(event)) return
        event.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragOver(false)
        hold(getDraggedOrders(event))
      }}
      className={cn(
        'flex flex-col gap-3 rounded-xl border-2 border-dashed border-violet-300 bg-violet-50/50 p-4 transition-colors dark:border-violet-900 dark:bg-violet-950/20',
        dragOver && 'border-violet-500 bg-violet-100/70 dark:bg-violet-950/50',
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-violet-800 dark:text-violet-300">
          <InboxIcon className="size-4" aria-hidden />
          Para reorganizar
        </h2>
        <span className="text-xs text-muted-foreground tabular-nums">
          {held.length
            ? `${held.length} OP(s) · ${formatDuration(total)} de produção · arraste para um dia da semana`
            : 'Arraste para cá um card de atraso ou use "Mandar para reorganizar" no dia.'}
        </span>
      </div>

      {held.length > 0 && (
        <>
          <ul className="flex flex-col gap-1.5">
            {held.map((order) => {
              const late = daysBetween(order.due_date, referenceDate)
              const checked = selected.has(order.id)
              const ids = checked && chosen.length > 1 ? chosen.map((item) => item.id) : [order.id]

              return (
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrastar é atalho; o mesmo se faz pelo seletor de dia
                <li
                  key={order.id}
                  draggable
                  onDragStart={(event) => setDraggedOrders(event, ids)}
                  className={cn(
                    'flex cursor-grab flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-background px-2 py-1.5 text-xs active:cursor-grabbing',
                    checked && 'ring-2 ring-violet-400',
                  )}
                  title="Arraste para um dia da semana"
                >
                  <GripVerticalIcon className="size-4 text-muted-foreground" aria-hidden />
                  <input
                    type="checkbox"
                    className="size-4 accent-violet-600"
                    checked={checked}
                    onChange={() => toggle(order.id)}
                    aria-label={`Marcar OP ${order.number}`}
                  />
                  <span className="font-mono">{order.number}</span>
                  <span className="text-muted-foreground tabular-nums">Lote {order.lot}</span>
                  <span className="max-w-64 truncate" title={order.component}>
                    {order.component}
                  </span>
                  <span className="tabular-nums">
                    Entrega {short(order.due_date)}
                    {late > 0 && (
                      <span className="ml-1 font-medium text-red-600 dark:text-red-400">
                        ({daysLabel(late)} de atraso)
                      </span>
                    )}
                  </span>
                  <span className="ml-auto tabular-nums">
                    {formatNumber(order.balance_qty, 0)} pç · {formatClock(workOf(order))}
                  </span>
                </li>
              )
            })}
          </ul>

          <div className="flex flex-wrap items-end gap-2">
            <div className="grid gap-1">
              <Label htmlFor={dateId} className="text-xs">
                Levar as marcadas para o dia
              </Label>
              <Input
                id={dateId}
                type="date"
                min={referenceDate}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="h-8 w-fit"
              />
            </div>
            <Button
              size="sm"
              disabled={!validDate || chosen.length === 0 || plan.isPending}
              onClick={() =>
                send(
                  chosen.map((order) => order.id),
                  date,
                )
              }
            >
              {validDate && chosen.length
                ? `Levar ${chosen.length} para ${short(date)}`
                : 'Marque e escolha um dia útil'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={plan.isPending || chosen.length === 0}
              onClick={() =>
                send(
                  chosen.map((order) => order.id),
                  null,
                )
              }
              title="Tira do card e volta para o dia automático (pela entrega)"
            >
              <Undo2Icon aria-hidden />
              Devolver ao automático
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
