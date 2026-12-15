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
  isInDailyPlan,
  type LateDayView,
  type PlanDayView,
  type PlanMode,
  type PlanTotals,
} from '../daily-plan'
import { percent } from '../percent'
import { hours, weekdayName } from '../plan-format'
import type { FactoryCapacity, QueueOrder } from '../production-api'
import { dayOrderRequest, moveItem, sequenceRows } from '../day-sequence'
import { daysBetween, daysLabel } from '../drag-orders'
import { useReorderQueue } from '../production-queries'
import { DaySequenceButton } from './day-sequence-dialog'
import { DayNotesButton } from './day-notes-panel'
import { MoveDayButton } from './move-day-dialog'
import { PlannedDayBadges } from './plan-day-dialog'
import { PositionControls } from './position-controls'
import { OwnTimesBadge } from './edit-times-dialog'
import { RowActionsMenu } from './row-actions-menu'
import { TransferredBadge } from './transfer-order-menu'

interface DailyPlanTableProps {
  orders: QueueOrder[]
  /** Hoje na fábrica: o plano começa aqui (ou no próximo dia útil). */
  referenceDate: string
  capacity: FactoryCapacity
  /** Distribuição da fila: pela entrega (padrão, como o PDF) ou dia cheio. */
  mode?: PlanMode
  /** Máquina da fila (para as observações dos dias). */
  machineId?: string
  onRegister: (order: QueueOrder) => void
}

const COLUMNS = [
  { title: 'Ordem no dia', className: 'w-28' },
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
  machineId,
  onRegister,
}: DailyPlanTableProps) {
  const lateDays = buildLateDays(orders, referenceDate)
  const weeks = buildDailyPlan(orders.filter(isInDailyPlan), {
    start_date: referenceDate,
    capacity_seconds: capacity.daily_seconds,
    mode,
  })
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
              <TableRow className="bg-late-soft hover:bg-late-soft/60">
                <TableCell colSpan={COLUMNS.length} className="py-2">
                  <span className="flex items-center gap-2 font-semibold text-late-fg">
                    <TriangleAlertIcon className="size-4" aria-hidden />
                    Atrasados: sequenciamento pendente de dias que já passaram
                  </span>
                </TableCell>
              </TableRow>
              {lateDays.map((day) => (
                <PlanDayRows
                  key={`late-${day.date}`}
                  day={day}
                  referenceDate={referenceDate}
                  mode={mode}
                  machineId={machineId}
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
                  referenceDate={referenceDate}
                  mode={mode}
                  machineId={machineId}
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
  referenceDate,
  mode = 'entrega',
  onRegister,
}: {
  day: PlanDayView | LateDayView
  referenceDate: string
  mode?: PlanMode
  onRegister: (order: QueueOrder) => void
}) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <PlanTableHeader />
        <TableBody>
          <PlanDayRows
            day={day}
            referenceDate={referenceDate}
            mode={mode}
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
  referenceDate,
  mode,
  machineId,
  onRegister,
  showDayHeader = true,
}: {
  day: PlanDayView | LateDayView
  referenceDate: string
  mode: PlanMode
  machineId?: string
  onRegister: (order: QueueOrder) => void
  showDayHeader?: boolean
}) {
  const reorder = useReorderQueue()
  const load = percent(day.totals.used_seconds, day.totals.capacity_seconds)
  const daysLate = 'days_late' in day ? day.days_late : null
  const isLateDay = daysLate !== null
  // Posição dentro do dia: 1º, 2º… entre as OPs que começam no dia.
  const sequence = sequenceRows(day, isLateDay).map((row) => row.order)
  const dayPosition = new Map(sequence.map((order, index) => [order.id, index]))

  function moveInDay(orderId: string, position: number) {
    const from = dayPosition.get(orderId)

    if (from === undefined || from === position - 1) return

    const ordered = moveItem(sequence, from, position - 1)

    reorder.mutate({
      machineId: ordered[0].machine_id,
      ...dayOrderRequest(ordered, { date: day.date, referenceDate, mode, isLateDay }),
    })
  }

  return (
    <>
      {showDayHeader && daysLate !== null && (
        <TableRow className="bg-late-soft hover:bg-late-soft/60">
          <TableCell colSpan={COLUMNS.length} className="py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-late-fg">
                {weekdayName(day.date)}, {formatCalendarDate(day.date)}
              </span>
              <Badge variant="destructive">
                Atrasado há {daysLate === 1 ? '1 dia' : `${daysLate} dias`}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {day.rows.length} OP(s) pendente(s)
              </span>
              <DaySequenceButton day={day} isLateDay referenceDate={referenceDate} mode={mode} />
              <MoveDayButton day={day} referenceDate={referenceDate} isLateDay />
              {machineId && (
                <DayNotesButton
                  machineId={machineId}
                  date={day.date}
                  orders={[...new Map(day.rows.map((row) => [row.order.id, row.order])).values()]}
                />
              )}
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
              <DaySequenceButton
                day={day}
                isLateDay={false}
                referenceDate={referenceDate}
                mode={mode}
              />
              <MoveDayButton day={day} referenceDate={referenceDate} isLateDay={false} />
              {machineId && (
                <DayNotesButton
                  machineId={machineId}
                  date={day.date}
                  orders={[...new Map(day.rows.map((row) => [row.order.id, row.order])).values()]}
                />
              )}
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
        // Dias de atraso: do dia que devia sair até o dia em que está no plano
        // (nos atrasados, até hoje).
        const lateBy = daysBetween(order.due_date, isLateDay ? referenceDate : day.date)

        return (
          <TableRow
            key={`${order.id}-${day.date}`}
            className={cn(row.late_finish && 'bg-late-soft hover:bg-late-soft/60')}
          >
            <TableCell>
              {dayPosition.has(order.id) && row.starts ? (
                <PositionControls
                  position={(dayPosition.get(order.id) ?? 0) + 1}
                  total={sequence.length}
                  orderNumber={order.number}
                  disabled={reorder.isPending || sequence.length < 2}
                  onMove={(position) => moveInDay(order.id, position)}
                />
              ) : row.starts ? (
                <span
                  className="flex items-center gap-1 text-xs text-muted-foreground"
                  title="OP atrasada encaixada nas horas livres; ordene no card de atrasados"
                >
                  encaixe
                </span>
              ) : (
                <span
                  className="flex items-center gap-1 text-xs text-muted-foreground"
                  title="Continuação da OP iniciada em um dia anterior"
                >
                  <CornerDownRightIcon className="size-3.5" aria-hidden />
                  continua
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
            <TableCell className="font-mono text-xs">
              <div className="flex flex-col items-start gap-1">
                {order.number}
                <TransferredBadge order={order} />
                <OwnTimesBadge order={order} />
              </div>
            </TableCell>
            <TableCell className="max-w-56 truncate" title={order.component}>
              {order.component}
            </TableCell>
            <TableCell className="whitespace-nowrap text-xs">{order.dimensions}</TableCell>
            <TableCell className="whitespace-nowrap">
              <div className="flex flex-col items-start gap-0.5">
                {lateBy > 0 ? (
                  <>
                    <span className="text-xs text-muted-foreground">Devia sair</span>
                    <span className="font-medium">{formatCalendarDate(order.due_date)}</span>
                    <span
                      className="rounded-md bg-late-soft px-1.5 py-0.5 text-xs font-medium text-late-fg tabular-nums"
                      title={
                        isLateDay
                          ? `Entrega ${formatCalendarDate(order.due_date)}; ainda pendente hoje.`
                          : `Entrega ${formatCalendarDate(order.due_date)}; planejada para ${formatCalendarDate(day.date)}.`
                      }
                    >
                      {daysLabel(lateBy)} de atraso ·{' '}
                      {hours(row.setup_seconds + row.production_seconds)}
                    </span>
                  </>
                ) : (
                  formatCalendarDate(order.due_date)
                )}
                <PlannedDayBadges order={order} />
                {lateBy <= 0 && row.late_finish && row.finishes && (
                  <span className="text-xs font-medium text-late-fg">Termina após a entrega</span>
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
              <div className="flex justify-end gap-1.5">
                <Button size="sm" variant="outline" onClick={() => onRegister(order)}>
                  <ClipboardCheckIcon aria-hidden />
                  Apontar
                </Button>
                <RowActionsMenu
                  order={order}
                  currentDate={day.date}
                  referenceDate={referenceDate}
                />
              </div>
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
          ? 'border-b-4 bg-late-soft hover:bg-late-soft/60'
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
