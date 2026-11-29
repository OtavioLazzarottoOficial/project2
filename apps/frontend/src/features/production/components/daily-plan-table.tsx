import { formatCalendarDate, formatClock, formatDuration, formatNumber } from '@repo/shared/format'
import {
  ClipboardCheckIcon,
  CornerDownRightIcon,
  CornerRightDownIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { Fragment } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import {
  buildDailyPlan,
  buildLateDays,
  type LateDayView,
  type PlanDayView,
  type PlanMode,
  type PlanTotals,
} from '../daily-plan'
import { percent } from '../percent'
import { hours, weekdayName } from '../plan-format'
import type { FactoryCapacity, QueueOrder } from '../production-api'
import { useMoveOrder } from '../production-queries'
import { PositionControls } from './position-controls'

interface DailyPlanTableProps {
  orders: QueueOrder[]
  /** Hoje na fábrica: o plano começa aqui (ou no próximo dia útil). */
  referenceDate: string
  capacity: FactoryCapacity
  /** Distribuição da fila: pela entrega (padrão, como o PDF) ou dia cheio. */
  mode?: PlanMode
  onRegister: (order: QueueOrder) => void
}

const COLUMNS = [
  { title: 'Posição', className: 'w-28' },
  { title: 'Produto' },
  { title: 'Lote' },
  { title: 'OP' },
  { title: 'Componente' },
  { title: 'Dimensões' },
  { title: 'Entrega' },
  { title: 'Peças no dia', className: 'text-right' },
  { title: 'm²', className: 'text-right' },
  { title: 'T.Setup', className: 'text-right' },
  { title: 'T. Produção', className: 'text-right' },
  { title: 'Ações', className: 'text-right' },
] as const

const NUM = 'text-right tabular-nums'

/**
 * Plano diário pela capacidade: a fila, na ordem atual, distribuída pelos dias
 * úteis (segunda a sexta) com horas × produtividade por dia. As OPs atrasadas
 * aparecem antes, agrupadas pela data de entrega original, e não entram no plano.
 */
export function DailyPlanTable({
  orders,
  referenceDate,
  capacity,
  mode = 'entrega',
  onRegister,
}: DailyPlanTableProps) {
  const lateDays = buildLateDays(orders, referenceDate)
  const weeks = buildDailyPlan(
    orders.filter((order) => !order.late),
    { start_date: referenceDate, capacity_seconds: capacity.daily_seconds, mode },
  )
  const lateTotals = lateDays.reduce<PlanTotals>(
    (total, day) => ({
      quantity: total.quantity + day.totals.quantity,
      area_m2: Math.round((total.area_m2 + day.totals.area_m2) * 100) / 100,
      setup_seconds: total.setup_seconds + day.totals.setup_seconds,
      production_seconds: total.production_seconds + day.totals.production_seconds,
      used_seconds: total.used_seconds + day.totals.used_seconds,
      capacity_seconds: 0,
    }),
    {
      quantity: 0,
      area_m2: 0,
      setup_seconds: 0,
      production_seconds: 0,
      used_seconds: 0,
      capacity_seconds: 0,
    },
  )

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <PlanTableHeader />
        <TableBody>
          {lateDays.length > 0 && (
            <>
              <TableRow className="bg-red-100 hover:bg-red-100 dark:bg-red-950/50">
                <TableCell colSpan={COLUMNS.length} className="py-2">
                  <span className="flex items-center gap-2 font-semibold text-red-700 dark:text-red-400">
                    <TriangleAlertIcon className="size-4" aria-hidden />
                    Atrasados: sequenciamento pendente de dias que já passaram
                  </span>
                </TableCell>
              </TableRow>
              {lateDays.map((day) => (
                <PlanDayRows
                  key={`late-${day.date}`}
                  day={day}
                  totalOrders={orders.length}
                  referenceDate={referenceDate}
                  onRegister={onRegister}
                />
              ))}
              <PlanTotalsRow variant="late" label="Total atrasado" totals={lateTotals} />
            </>
          )}
          {weeks.map((week) => (
            <Fragment key={week.start}>
              {week.days.map((day) => (
                <PlanDayRows
                  key={day.date}
                  day={day}
                  totalOrders={orders.length}
                  referenceDate={referenceDate}
                  onRegister={onRegister}
                />
              ))}
              <PlanTotalsRow
                variant="week"
                label={`Total da semana ${formatCalendarDate(week.start).slice(0, 5)} a ${formatCalendarDate(week.end).slice(0, 5)}`}
                totals={week.totals}
              />
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** Plano de um único dia em tabela (usado no modal da visão em cards). */
export function DailyPlanDayTable({
  day,
  totalOrders,
  referenceDate,
  onRegister,
}: {
  day: PlanDayView
  totalOrders: number
  referenceDate: string
  onRegister: (order: QueueOrder) => void
}) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <PlanTableHeader />
        <TableBody>
          <PlanDayRows
            day={day}
            totalOrders={totalOrders}
            referenceDate={referenceDate}
            onRegister={onRegister}
            showDayHeader={false}
          />
        </TableBody>
      </Table>
    </div>
  )
}

function PlanTableHeader() {
  return (
    <TableHeader>
      <TableRow>
        {COLUMNS.map((column) => (
          <TableHead
            key={column.title}
            className={cn('whitespace-nowrap', 'className' in column && column.className)}
          >
            {column.title}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  )
}

function PlanDayRows({
  day,
  totalOrders,
  referenceDate,
  onRegister,
  showDayHeader = true,
}: {
  day: PlanDayView | LateDayView
  totalOrders: number
  referenceDate: string
  onRegister: (order: QueueOrder) => void
  showDayHeader?: boolean
}) {
  const move = useMoveOrder()
  const load = percent(day.totals.used_seconds, day.totals.capacity_seconds)
  const daysLate = 'days_late' in day ? day.days_late : null

  return (
    <>
      {showDayHeader && daysLate !== null && (
        <TableRow className="bg-red-50 hover:bg-red-50 dark:bg-red-950/30">
          <TableCell colSpan={COLUMNS.length} className="py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-red-700 dark:text-red-400">
                {weekdayName(day.date)}, {formatCalendarDate(day.date)}
              </span>
              <Badge variant="destructive">
                Atrasado há {daysLate === 1 ? '1 dia' : `${daysLate} dias`}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {day.rows.length} OP(s) pendente(s)
              </span>
              <span className="ml-auto flex items-center gap-2 text-xs">
                <span className="tabular-nums text-muted-foreground">
                  {hours(day.totals.used_seconds)} de produção pendente
                </span>
                <span className="rounded-md border bg-background px-2 py-0.5 font-medium tabular-nums">
                  {formatNumber(day.totals.area_m2)} m²
                </span>
              </span>
            </div>
          </TableCell>
        </TableRow>
      )}
      {showDayHeader && daysLate === null && (
        <TableRow className="bg-muted/60 hover:bg-muted/60">
          <TableCell colSpan={COLUMNS.length} className="py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">
                {weekdayName(day.date)}, {formatCalendarDate(day.date)}
              </span>
              {day.date === referenceDate && <Badge>Hoje</Badge>}
              <span className="text-xs text-muted-foreground">{day.rows.length} OP(s)</span>
              <span className="ml-auto flex items-center gap-2 text-xs">
                <span className="tabular-nums text-muted-foreground">
                  {hours(day.totals.used_seconds)} de {hours(day.totals.capacity_seconds)} ({load}%)
                </span>
                <progress
                  aria-label={`Ocupação do dia ${formatCalendarDate(day.date)}: ${load}%`}
                  max={100}
                  value={load}
                  className="h-2 w-24 appearance-none overflow-hidden rounded-full bg-background [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-background [&::-webkit-progress-value]:bg-primary"
                />
                <span className="rounded-md border bg-background px-2 py-0.5 font-medium tabular-nums">
                  {formatNumber(day.totals.area_m2)} m²
                </span>
              </span>
            </div>
          </TableCell>
        </TableRow>
      )}
      {day.rows.map((row) => {
        const { order } = row

        return (
          <TableRow
            key={`${order.id}-${day.date}`}
            className={cn(row.late_finish && 'bg-red-50 hover:bg-red-100/70 dark:bg-red-950/30')}
          >
            <TableCell>
              {row.starts ? (
                <PositionControls
                  position={row.index + 1}
                  total={totalOrders}
                  orderNumber={order.number}
                  disabled={move.isPending}
                  onMove={(position) => move.mutate({ orderId: order.id, position })}
                />
              ) : (
                <span
                  className="flex items-center gap-1 text-xs text-muted-foreground"
                  title="Continuação da OP iniciada em um dia anterior"
                >
                  <CornerDownRightIcon className="size-3.5" aria-hidden />
                  {row.index + 1}
                </span>
              )}
            </TableCell>
            <TableCell className="max-w-48 truncate" title={order.product}>
              {order.product}
            </TableCell>
            <TableCell
              className="whitespace-nowrap"
              title={`Programação ${formatCalendarDate(order.schedule_date)} - lote ${order.lot}`}
            >
              <div className="flex flex-col">
                <span className="font-medium tabular-nums">{order.lot}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatCalendarDate(order.schedule_date)}
                </span>
              </div>
            </TableCell>
            <TableCell className="font-mono text-xs">{order.number}</TableCell>
            <TableCell className="max-w-56 truncate" title={order.component}>
              {order.component}
            </TableCell>
            <TableCell className="whitespace-nowrap text-xs">{order.dimensions}</TableCell>
            <TableCell className="whitespace-nowrap">
              <div className="flex flex-col gap-0.5">
                {formatCalendarDate(order.due_date)}
                {row.late_finish && row.finishes && (
                  <span className="text-xs font-medium text-red-600 dark:text-red-400">
                    {order.late ? 'Entrega vencida' : 'Termina após a entrega'}
                  </span>
                )}
              </div>
            </TableCell>
            <TableCell className={NUM}>
              <div className="flex flex-col items-end gap-0.5">
                <span className="font-medium">{formatNumber(row.quantity, 0)}</span>
                {!(row.starts && row.finishes) && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    de {formatNumber(order.balance_qty, 0)}
                    {!row.finishes && (
                      <CornerRightDownIcon
                        className="size-3"
                        aria-label="continua no próximo dia"
                      />
                    )}
                  </span>
                )}
              </div>
            </TableCell>
            <TableCell className={NUM}>{formatNumber(row.area_m2)}</TableCell>
            <TableCell className={cn(NUM, row.setup_seconds === 0 && 'text-muted-foreground')}>
              {formatClock(row.setup_seconds)}
            </TableCell>
            <TableCell className={NUM}>{formatClock(row.production_seconds)}</TableCell>
            <TableCell className="text-right">
              <Button size="sm" variant="outline" onClick={() => onRegister(order)}>
                <ClipboardCheckIcon aria-hidden />
                Apontar
              </Button>
            </TableCell>
          </TableRow>
        )
      })}

      <PlanTotalsRow
        label={daysLate === null ? 'Total do dia' : 'Total pendente do dia'}
        totals={day.totals}
      />
    </>
  )
}

function PlanTotalsRow({
  label,
  totals,
  variant = 'day',
}: {
  label: string
  totals: PlanTotals
  variant?: 'day' | 'week' | 'late'
}) {
  const cell = cn(NUM, 'whitespace-nowrap font-semibold')
  const week = variant === 'week' || variant === 'late'

  return (
    <TableRow
      className={cn(
        variant === 'late'
          ? 'border-b-4 bg-red-100 hover:bg-red-100 dark:bg-red-950/50'
          : week
            ? 'border-b-4 bg-primary/10 hover:bg-primary/10'
            : 'border-b-2 bg-muted/30 hover:bg-muted/30',
      )}
    >
      <TableCell
        colSpan={7}
        className={cn(
          'text-right font-semibold',
          week ? 'text-sm' : 'text-xs text-muted-foreground',
        )}
      >
        {label}
        <span className="ml-2 font-normal text-muted-foreground">
          {totals.capacity_seconds > 0
            ? `ocupação ${hours(totals.used_seconds)} de ${hours(totals.capacity_seconds)}`
            : `pendente ${hours(totals.used_seconds)}`}
        </span>
      </TableCell>
      <TableCell className={cell}>{formatNumber(totals.quantity, 0)}</TableCell>
      <TableCell className={cell}>{formatNumber(totals.area_m2)}</TableCell>
      <TableCell className={cell}>{formatDuration(totals.setup_seconds)}</TableCell>
      <TableCell className={cell}>{formatDuration(totals.production_seconds)}</TableCell>
      <TableCell />
    </TableRow>
  )
}
