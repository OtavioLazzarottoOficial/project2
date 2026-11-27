import { formatCalendarDate, formatClock } from '@repo/shared/format'
import { ArrowDownIcon, ArrowUpIcon, ClipboardCheckIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { QueueOrder } from '../production-api'
import { useMoveOrder } from '../production-queries'
import { LateBadge, PreviousActivityBadge } from './status-badges'

interface QueueTableProps {
  orders: QueueOrder[]
  onRegister: (order: QueueOrder) => void
}

const qty = (value: number) => value.toLocaleString('pt-BR')

/** Fila do PCP: ordem sequenciada, reordenação manual (RF-006) e apontamento. */
export function QueueTable({ orders, onRegister }: QueueTableProps) {
  const move = useMoveOrder()

  function moveTo(order: QueueOrder, position: number) {
    const clamped = Math.min(Math.max(position, 1), orders.length)

    move.mutate({ orderId: order.id, position: clamped })
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-28">Posição</TableHead>
            <TableHead>Entrega</TableHead>
            <TableHead>Produto</TableHead>
            <TableHead>Lote</TableHead>
            <TableHead>OP</TableHead>
            <TableHead>Componente</TableHead>
            <TableHead>Dimensões</TableHead>
            <TableHead className="text-right">Nec</TableHead>
            <TableHead className="text-right">Rea</TableHead>
            <TableHead className="text-right">Sal</TableHead>
            <TableHead>Atv. anterior</TableHead>
            <TableHead className="text-right" title="Setup só conta quando o componente muda">
              Setup
            </TableHead>
            <TableHead className="text-right">T. Produção</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.map((order, index) => (
            <TableRow
              key={order.id}
              className={cn(order.late && 'bg-red-50 hover:bg-red-100/70 dark:bg-red-950/30')}
            >
              <TableCell>
                <div className="flex items-center gap-1">
                  <PositionInput
                    position={index + 1}
                    max={orders.length}
                    disabled={move.isPending}
                    label={`Posição da OP ${order.number}`}
                    onCommit={(position) => moveTo(order, position)}
                  />
                  <div className="flex flex-col">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-5"
                      disabled={index === 0 || move.isPending}
                      onClick={() => moveTo(order, index)}
                      aria-label={`Subir OP ${order.number}`}
                    >
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-5"
                      disabled={index === orders.length - 1 || move.isPending}
                      onClick={() => moveTo(order, index + 2)}
                      aria-label={`Descer OP ${order.number}`}
                    >
                      <ArrowDownIcon />
                    </Button>
                  </div>
                </div>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <div className="flex flex-col gap-1">
                  {formatCalendarDate(order.due_date)}
                  {order.late && <LateBadge />}
                </div>
              </TableCell>
              <TableCell className="max-w-48 truncate" title={order.product}>
                {order.product}
              </TableCell>
              <TableCell className="whitespace-nowrap">{order.lot}</TableCell>
              <TableCell className="font-mono text-xs">{order.number}</TableCell>
              <TableCell className="max-w-56 truncate" title={order.component}>
                {order.component}
              </TableCell>
              <TableCell className="whitespace-nowrap text-xs">{order.dimensions}</TableCell>
              <TableCell className="text-right tabular-nums">{qty(order.required_qty)}</TableCell>
              <TableCell className="text-right tabular-nums">{qty(order.produced_qty)}</TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {qty(order.balance_qty)}
              </TableCell>
              <TableCell>
                <PreviousActivityBadge
                  status={order.previous_activity_status}
                  quantity={order.previous_activity_qty}
                />
              </TableCell>
              <TableCell
                className={cn(
                  'text-right tabular-nums',
                  order.effective_setup_seconds === 0 && 'text-muted-foreground',
                )}
                title={`Setup cadastrado: ${formatClock(order.setup_seconds)}`}
              >
                {formatClock(order.effective_setup_seconds)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatClock(order.production_seconds)}
              </TableCell>
              <TableCell className="text-right">
                <Button size="sm" variant="outline" onClick={() => onRegister(order)}>
                  <ClipboardCheckIcon aria-hidden />
                  Apontar
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function PositionInput({
  position,
  max,
  disabled,
  label,
  onCommit,
}: {
  position: number
  max: number
  disabled: boolean
  label: string
  onCommit: (position: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    const value = Number(draft)

    setDraft(null)

    if (draft !== null && Number.isInteger(value) && value >= 1 && value !== position) {
      onCommit(value)
    }
  }

  return (
    <Input
      type="number"
      min={1}
      max={max}
      aria-label={label}
      title="Digite a nova posição e pressione Enter"
      className="h-8 w-16 tabular-nums"
      disabled={disabled}
      value={draft ?? String(position)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur()
        }

        if (event.key === 'Escape') {
          setDraft(null)
        }
      }}
    />
  )
}
