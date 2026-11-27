import { formatCalendarDate, formatClock } from '@repo/shared/format'
import { ClipboardCheckIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { QueueOrder } from '../production-api'
import { LateBadge, PreviousActivityBadge } from './status-badges'

interface OperatorQueueProps {
  orders: QueueOrder[]
  onRegister: (order: QueueOrder) => void
}

/** Fila do operador em cartões, legível em tablet/celular (RNF-001). */
export function OperatorQueue({ orders, onRegister }: OperatorQueueProps) {
  return (
    <ol className="grid gap-3">
      {orders.map((order, index) => (
        <li key={order.id}>
          <Card className={cn(index === 0 && 'border-primary ring-1 ring-primary/30')}>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={index === 0 ? 'default' : 'secondary'}>
                  {index === 0 ? 'Próxima' : `${index + 1}º`}
                </Badge>
                {order.late && <LateBadge />}
                <PreviousActivityBadge
                  status={order.previous_activity_status}
                  quantity={order.previous_activity_qty}
                />
              </div>
              <CardTitle className="text-lg">{order.component}</CardTitle>
              <CardDescription>
                {order.product} · Lote {order.lot} · OP {order.number}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-muted-foreground">Entrega</dt>
                  <dd className="font-medium">{formatCalendarDate(order.due_date)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Dimensões</dt>
                  <dd className="font-medium">{order.dimensions}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Saldo / Nec</dt>
                  <dd className="text-lg font-semibold tabular-nums">
                    {order.balance_qty.toLocaleString('pt-BR')}
                    <span className="text-sm font-normal text-muted-foreground">
                      {' '}
                      / {order.required_qty.toLocaleString('pt-BR')}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Tempo previsto</dt>
                  <dd className="font-medium tabular-nums">
                    {formatClock(order.production_seconds + order.effective_setup_seconds)}
                  </dd>
                </div>
              </dl>
              <Button size="lg" className="h-12" onClick={() => onRegister(order)}>
                <ClipboardCheckIcon aria-hidden />
                Apontar produção
              </Button>
            </CardContent>
          </Card>
        </li>
      ))}
    </ol>
  )
}
