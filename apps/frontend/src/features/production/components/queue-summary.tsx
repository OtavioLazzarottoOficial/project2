import { formatDuration, formatNumber } from '@repo/shared/format'
import type { QueueOrder } from '../production-api'

/** Indicadores da fila: OPs, saldo, atrasadas e tempo previsto (produção + setup efetivo). */
export function QueueSummary({ orders }: { orders: QueueOrder[] }) {
  const balance = orders.reduce((sum, order) => sum + order.balance_qty, 0)
  const area = orders.reduce((sum, order) => sum + order.area_m2, 0)
  const late = orders.filter((order) => order.late).length
  const production = orders.reduce((sum, order) => sum + order.production_seconds, 0)
  const setup = orders.reduce((sum, order) => sum + order.effective_setup_seconds, 0)

  const items = [
    { label: 'OPs na fila', value: orders.length.toLocaleString('pt-BR') },
    { label: 'Peças a produzir', value: balance.toLocaleString('pt-BR') },
    {
      label: 'm² na fila',
      value: formatNumber(area),
      hint: 'Soma do m² das OPs da fila, como nos totais do mapa',
    },
    { label: 'Atrasadas', value: late.toLocaleString('pt-BR'), alert: late > 0 },
    {
      label: 'Tempo previsto',
      value: formatDuration(production + setup),
      hint: `Produção ${formatDuration(production)} + setup ${formatDuration(setup)}`,
    },
  ]

  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border bg-card p-3" title={item.hint}>
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd
            className={
              item.alert
                ? 'text-xl font-semibold tabular-nums text-red-600 dark:text-red-400'
                : 'text-xl font-semibold tabular-nums'
            }
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
