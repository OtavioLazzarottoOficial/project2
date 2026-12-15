import { formatNumber } from '@repo/shared/format'
import { weekOf } from '@repo/shared/week'
import { cn } from '@/lib/utils'
import {
  buildDailyPlan,
  buildLateDays,
  fillLastWeek,
  freeSeconds,
  isInDailyPlan,
} from '../daily-plan'
import { hours } from '../plan-format'
import type { FactoryCapacity, QueueOrder } from '../production-api'

const ops = (count: number) => (count === 1 ? '1 OP' : `${count} OPs`)

/**
 * Resumo da máquina em quatro números: fila, carga em dias, atrasadas e horas
 * livres até sexta. O detalhe fica nos cards e nos modais.
 */
export function MachineSummary({
  orders,
  referenceDate,
  capacity,
}: {
  orders: QueueOrder[]
  referenceDate: string
  capacity: FactoryCapacity
}) {
  const pending = orders.filter((order) => order.balance_qty > 0)
  const work = pending.reduce(
    (total, order) => total + order.effective_setup_seconds + order.production_seconds,
    0,
  )
  const pieces = pending.reduce((total, order) => total + order.balance_qty, 0)
  const lateDays = buildLateDays(orders, referenceDate)
  const lateOrders = lateDays.reduce((total, day) => total + day.rows.length, 0)
  const lateSeconds = lateDays.reduce((total, day) => total + day.totals.used_seconds, 0)
  const { end } = weekOf(referenceDate)
  const freeThisWeek = fillLastWeek(
    buildDailyPlan(orders.filter(isInDailyPlan), {
      start_date: referenceDate,
      capacity_seconds: capacity.daily_seconds,
    }),
    capacity.daily_seconds,
  )
    .flatMap((week) => week.days)
    .filter((day) => day.date <= end)
    .reduce((total, day) => total + freeSeconds(day.totals), 0)
  const loadDays = capacity.daily_seconds > 0 ? work / capacity.daily_seconds : 0

  const items = [
    {
      label: 'Fila',
      value: ops(pending.length),
      detail: `${pieces.toLocaleString('pt-BR')} peças`,
    },
    {
      label: 'Carga',
      value: `${formatNumber(loadDays, 1)} dias`,
      detail: `${hours(work)} de produção`,
    },
    {
      label: 'Atrasadas',
      value: lateOrders ? ops(lateOrders) : 'Nenhuma',
      detail: lateOrders ? `${hours(lateSeconds)} pendentes` : 'tudo em dia',
      tone: lateOrders ? 'late' : undefined,
    },
    {
      label: 'Livre até sexta',
      value: hours(freeThisWeek),
      detail: 'horas de produção sem OP',
      tone: freeThisWeek > 0 ? 'ok' : undefined,
    },
  ] as const

  return (
    <div className="flex flex-col gap-1.5">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.label}
            className={cn(
              'rounded-xl border bg-card px-4 py-3',
              'tone' in item && item.tone === 'late' && 'border-late-border bg-late-soft',
            )}
          >
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd
              className={cn(
                'text-2xl font-semibold tabular-nums',
                'tone' in item && item.tone === 'late' && 'text-late-fg',
                'tone' in item && item.tone === 'ok' && 'text-ok-fg',
              )}
            >
              {item.value}
            </dd>
            <dd className="text-xs text-muted-foreground tabular-nums">{item.detail}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        Dia útil de {formatNumber(capacity.daily_hours, 1)} h:{' '}
        {formatNumber(capacity.efficiency * 100, 0)}% produzindo ({hours(capacity.daily_seconds)}) e{' '}
        {formatNumber((1 - capacity.efficiency) * 100, 0)}% de reserva para setups, pausas e
        paradas. Segunda a sexta, a partir de hoje.
      </p>
    </div>
  )
}
