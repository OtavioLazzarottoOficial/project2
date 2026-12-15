import { formatCalendarDate, formatClock, formatDuration, formatNumber } from '@repo/shared/format'
import { ClipboardCheckIcon } from 'lucide-react'
import { Fragment } from 'react'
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
import { formatPieceTime } from '../format-piece-time'
import { type DayTotals, groupDaysByWeek, groupQueueByDay } from '../group-queue-by-day'
import type { QueueOrder } from '../production-api'
import { useMoveOrder } from '../production-queries'
import { PositionControls } from './position-controls'
import { OwnTimesBadge } from './edit-times-dialog'
import { RowActionsMenu } from './row-actions-menu'
import { TransferredBadge } from './transfer-order-menu'
import { LateBadge, PreviousActivityBadge } from './status-badges'

interface QueueTableProps {
  orders: QueueOrder[]
  /** Hoje na fábrica (para escolher outro dia da OP). */
  referenceDate: string
  onRegister: (order: QueueOrder) => void
}

/** Mesmas colunas do Mapa de Sequenciamento do ERP, mais posição e ações. */
const COLUMNS = [
  { title: 'Posição', className: 'w-28' },
  { title: 'Produto' },
  { title: 'Prog - Lote' },
  { title: 'OP' },
  { title: 'Componente' },
  { title: 'Dimensões' },
  { title: 'm²', className: 'text-right' },
  { title: 'Atv. Anterior' },
  { title: 'Nec', className: 'text-right' },
  { title: 'Rea', className: 'text-right' },
  { title: 'Sal', className: 'text-right' },
  { title: 'PC/Ciclo', className: 'text-right' },
  { title: 'T.Setup', className: 'text-right' },
  { title: 'T. Para 1 PC', className: 'text-right' },
  { title: 'T. Produção', className: 'text-right' },
  { title: 'Ações', className: 'text-right' },
] as const

const NUM = 'text-right tabular-nums'

/**
 * Fila do PCP agrupada por data de entrega como o PDF do ERP, mantendo a
 * ordem de execução, a reordenação manual (RF-006) e o apontamento.
 */
export function QueueTable({ orders, referenceDate, onRegister }: QueueTableProps) {
  const move = useMoveOrder()
  const weeks = groupDaysByWeek(groupQueueByDay(orders))

  function moveTo(order: QueueOrder, position: number) {
    move.mutate({ orderId: order.id, position })
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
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
        <TableBody>
          {weeks.map((week) => (
            <Fragment key={`${week.start}-${week.days[0].start_index}`}>
              {week.days.map((day) => (
                <Fragment key={`${day.due_date}-${day.start_index}`}>
                  <TableRow className="bg-muted/60 hover:bg-muted/60">
                    <TableCell colSpan={COLUMNS.length} className="py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">
                          Data Entrega {formatCalendarDate(day.due_date)}
                        </span>
                        {day.continuation && (
                          <span
                            className="text-xs text-muted-foreground"
                            title="Esta data já apareceu antes na fila: a ordem manual intercalou datas de entrega."
                          >
                            (continuação)
                          </span>
                        )}
                        {day.late && <LateBadge />}
                        <span className="text-xs text-muted-foreground">
                          {day.orders.length} OP(s)
                        </span>
                        <span className="ml-auto rounded-md border bg-background px-2 py-0.5 text-xs font-medium tabular-nums">
                          {formatNumber(day.totals.area_m2)} m²
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>

                  {day.orders.map((order, offset) => {
                    const index = day.start_index + offset

                    return (
                      <TableRow
                        key={order.id}
                        className={cn(order.late && 'bg-late-soft hover:bg-late-soft/60')}
                      >
                        <TableCell>
                          <PositionControls
                            position={index + 1}
                            total={orders.length}
                            orderNumber={order.number}
                            disabled={move.isPending}
                            onMove={(position) => moveTo(order, position)}
                          />
                        </TableCell>
                        <TableCell className="max-w-48 truncate" title={order.product}>
                          {order.product}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatCalendarDate(order.schedule_date)} - {order.lot}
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
                        <TableCell className="whitespace-nowrap text-xs">
                          {order.dimensions}
                        </TableCell>
                        <TableCell className={NUM}>{formatNumber(order.area_m2)}</TableCell>
                        <TableCell>
                          <PreviousActivityBadge
                            status={order.previous_activity_status}
                            quantity={order.previous_activity_qty}
                          />
                        </TableCell>
                        <TableCell className={NUM}>{formatNumber(order.required_qty)}</TableCell>
                        <TableCell className={NUM}>{formatNumber(order.produced_qty)}</TableCell>
                        <TableCell className={cn(NUM, 'font-medium')}>
                          {formatNumber(order.balance_qty)}
                        </TableCell>
                        <TableCell className={NUM}>{order.pieces_per_cycle}</TableCell>
                        <TableCell
                          className={cn(
                            NUM,
                            order.effective_setup_seconds === 0 &&
                              'text-muted-foreground line-through',
                          )}
                          title={
                            order.effective_setup_seconds === 0
                              ? 'Sem setup nesta posição: mesmo componente da OP anterior.'
                              : undefined
                          }
                        >
                          {formatClock(order.setup_seconds)}
                        </TableCell>
                        <TableCell className={NUM}>
                          {formatPieceTime(order.piece_seconds)}
                        </TableCell>
                        <TableCell className={NUM}>
                          {formatClock(order.production_seconds)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => onRegister(order)}>
                              <ClipboardCheckIcon aria-hidden />
                              Apontar
                            </Button>
                            <RowActionsMenu
                              order={order}
                              currentDate={order.planned_date ?? order.due_date}
                              referenceDate={referenceDate}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}

                  <TotalsRow label="Total do dia" totals={day.totals} />
                </Fragment>
              ))}
              <TotalsRow
                variant="week"
                label={`Total da semana ${formatCalendarDate(week.start).slice(0, 5)} a ${formatCalendarDate(week.end).slice(0, 5)}${week.continuation ? ' (continuação)' : ''}`}
                totals={week.totals}
              />
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function TotalsRow({
  label,
  totals,
  variant = 'day',
}: {
  label: string
  totals: DayTotals
  variant?: 'day' | 'week'
}) {
  const cell = cn(NUM, 'whitespace-nowrap font-semibold')
  const week = variant === 'week'

  return (
    <TableRow
      className={cn(
        week
          ? 'border-b-4 bg-primary/10 hover:bg-primary/10'
          : 'border-b-2 bg-muted/30 hover:bg-muted/30',
      )}
    >
      <TableCell
        colSpan={6}
        className={cn(
          'text-right font-semibold',
          week ? 'text-sm' : 'text-xs text-muted-foreground',
        )}
      >
        {label}
      </TableCell>
      <TableCell className={cell}>{formatNumber(totals.area_m2)}</TableCell>
      <TableCell className={cn(cell, 'text-left')}>
        {formatNumber(totals.previous_activity_qty)}
      </TableCell>
      <TableCell className={cell}>{formatNumber(totals.required_qty)}</TableCell>
      <TableCell className={cell}>{formatNumber(totals.produced_qty)}</TableCell>
      <TableCell className={cell}>{formatNumber(totals.balance_qty)}</TableCell>
      <TableCell className={cell}>{totals.pieces_per_cycle}</TableCell>
      <TableCell
        className={cell}
        title={`Setup efetivo na sequência: ${formatDuration(totals.effective_setup_seconds)}`}
      >
        {formatDuration(totals.setup_seconds)}
      </TableCell>
      <TableCell className={cell}>{formatDuration(totals.piece_seconds)}</TableCell>
      <TableCell className={cell}>{formatDuration(totals.production_seconds)}</TableCell>
      <TableCell />
    </TableRow>
  )
}
