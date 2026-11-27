import { formatCalendarDate, formatClock, formatDuration, formatNumber } from '@repo/shared/format'
import { cn } from '@/lib/utils'
import type { GroupTotals, PreviousActivityStatus, SequencingMap } from '../production-api'

const HEAD = 'bg-[#4f7a73] px-1.5 py-1 text-center font-semibold text-white'
const CELL = 'border border-black/15 px-1.5 py-0.5 dark:border-white/15'
const NUM = cn(CELL, 'text-right tabular-nums')

/** Tempo por peça pode ter fração (ex.: 19,5 s), que o ERP exibe arredondada. */
function formatPieceTime(seconds: number) {
  if (Number.isInteger(seconds)) {
    return formatClock(seconds)
  }

  const fraction = (seconds % 1).toFixed(1).slice(1).replace('.', ',')

  return `${formatClock(Math.floor(seconds))}${fraction}`
}

const LATE_ROW = 'bg-red-700 text-white dark:bg-red-900'

const ACTIVITY_CELL: Record<PreviousActivityStatus, string> = {
  LIBERADA: 'bg-green-700 text-white',
  PARCIAL: 'bg-amber-500 text-black',
  BLOQUEADA: 'bg-red-600 text-white',
}

function TotalsRow({ totals, label }: { totals: GroupTotals; label?: string }) {
  const style = cn(NUM, 'bg-[#4f7a73] font-semibold text-white')

  return (
    <tr>
      <td colSpan={5} className="text-right font-semibold">
        {label}
      </td>
      <td className={style}>{formatNumber(totals.area_m2)}</td>
      <td className={style}>{formatNumber(totals.previous_activity_qty)}</td>
      <td className={style}>{formatNumber(totals.required_qty)}</td>
      <td className={style}>{formatNumber(totals.produced_qty)}</td>
      <td className={style}>{formatNumber(totals.balance_qty)}</td>
      <td className={style}>{totals.pieces_per_cycle}</td>
      <td className={style}>{formatDuration(totals.setup_seconds)}</td>
      <td className={style}>{formatDuration(totals.piece_seconds)}</td>
      <td className={style}>{formatDuration(totals.production_seconds)}</td>
    </tr>
  )
}

/** RF-009: mesmo conteúdo do PDF do ERP, gerado do estado atual. */
export function SequencingMapView({ map }: { map: SequencingMap }) {
  return (
    <article className="grid gap-6 text-xs text-foreground print:text-[9px]">
      <header className="flex flex-wrap items-end justify-between gap-2 border-b pb-3">
        <div>
          <h2 className="text-lg font-bold underline underline-offset-4">Mapa de Sequenciamento</h2>
          <p className="font-semibold">
            Referente ao período {formatCalendarDate(map.from)} até {formatCalendarDate(map.to)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-base font-semibold">{map.machine.name}</p>
          <p className="text-muted-foreground">
            Emitido em {formatCalendarDate(map.reference_date)}
          </p>
        </div>
      </header>

      {map.groups.length === 0 && (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nenhuma OP com entrega neste período.
        </p>
      )}

      {map.groups.map((group) => (
        <section key={group.due_date} className="break-inside-avoid overflow-x-auto">
          <h3 className="mb-1 text-center text-sm font-bold">{map.machine.name}</h3>
          <table className="w-full min-w-[1100px] border-collapse">
            <thead>
              <tr>
                <th colSpan={7} className="pb-1 text-left text-sm font-bold">
                  Data Entrega {formatCalendarDate(group.due_date)}
                </th>
                <th colSpan={3} className={HEAD}>
                  QNT
                </th>
                <td colSpan={4} aria-hidden />
              </tr>
              <tr>
                {[
                  'Produto',
                  'Prog - Lote',
                  'OP',
                  'Componente',
                  'Dimensões',
                  'm²',
                  'Atv. Anterior',
                  'Nec',
                  'Rea',
                  'Sal',
                  'PC/Ciclo',
                  'T.Setup',
                  'T. Para 1 PC',
                  'T. Produção',
                ].map((title) => (
                  <th key={title} className={cn(HEAD, 'border border-black/20')}>
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {group.orders.map((order) => (
                <tr key={order.id} className={cn(order.late && LATE_ROW)}>
                  <td className={cn(CELL, 'max-w-40')}>{order.product}</td>
                  <td className={cn(CELL, 'whitespace-nowrap text-center')}>
                    {formatCalendarDate(order.schedule_date)} - {order.lot}
                  </td>
                  <td className={cn(CELL, 'text-center')}>{order.number}</td>
                  <td className={cn(CELL, 'max-w-56')}>{order.component}</td>
                  <td className={cn(CELL, 'whitespace-nowrap text-center')}>{order.dimensions}</td>
                  <td className={NUM}>{formatNumber(order.area_m2)}</td>
                  <td
                    className={cn(NUM, ACTIVITY_CELL[order.previous_activity_status])}
                    title={order.previous_activity_status}
                  >
                    {formatNumber(order.previous_activity_qty)}
                  </td>
                  <td className={NUM}>{formatNumber(order.required_qty)}</td>
                  <td className={NUM}>{formatNumber(order.produced_qty)}</td>
                  <td className={NUM}>{formatNumber(order.balance_qty)}</td>
                  <td className={cn(CELL, 'text-center')}>{order.pieces_per_cycle}</td>
                  <td className={cn(CELL, 'text-center tabular-nums')}>
                    {formatClock(order.setup_seconds)}
                  </td>
                  <td className={cn(CELL, 'text-center tabular-nums')}>
                    {formatPieceTime(order.piece_seconds)}
                  </td>
                  <td className={cn(CELL, 'text-center tabular-nums')}>
                    {formatClock(order.production_seconds)}
                  </td>
                </tr>
              ))}
              <TotalsRow totals={group.totals} />
            </tbody>
          </table>
        </section>
      ))}

      {map.groups.length > 0 && (
        <>
          <table className="w-full min-w-[1100px] border-collapse">
            <tbody>
              <TotalsRow totals={map.totals} label="Total:" />
            </tbody>
          </table>

          <div className="grid gap-6 md:grid-cols-3 print:grid-cols-3">
            <SummaryTable
              title="Resumo por data"
              unit="QNT"
              columns={['Data', 'Nec', 'Rea', 'Sal', 'T. Produção']}
              rows={map.by_date.map((row) => ({
                key: row.due_date,
                late: row.late,
                cells: [
                  formatCalendarDate(row.due_date),
                  formatNumber(row.required_qty, 1),
                  formatNumber(row.produced_qty, 1),
                  formatNumber(row.balance_qty),
                  formatClock(row.production_seconds),
                ],
              }))}
              footer={[
                'Total',
                formatNumber(map.totals.required_qty),
                formatNumber(map.totals.produced_qty),
                formatNumber(map.totals.balance_qty),
                formatDuration(map.totals.production_seconds),
              ]}
            />
            <SummaryTable
              title="Resumo por lotes"
              unit="QNT"
              columns={['Programação', 'Lote', 'Nec', 'Rea', 'Sal', 'T. Produção']}
              rows={map.by_lot.map((row) => ({
                key: `${row.schedule_date}-${row.lot}`,
                late: row.late,
                cells: [
                  formatCalendarDate(row.schedule_date),
                  row.lot,
                  formatNumber(row.required_qty, 1),
                  formatNumber(row.produced_qty, 1),
                  formatNumber(row.balance_qty),
                  formatClock(row.production_seconds),
                ],
              }))}
              footer={[
                'Total',
                '',
                formatNumber(map.totals.required_qty),
                formatNumber(map.totals.produced_qty),
                formatNumber(map.totals.balance_qty),
                formatDuration(map.totals.production_seconds),
              ]}
            />
            <SummaryTable
              title="Resumo para serraria"
              unit="m³"
              columns={['Bitola', 'Nec', 'Rea', 'Sal']}
              rows={map.sawmill.map((row) => ({
                key: row.gauge,
                late: false,
                cells: [
                  row.gauge,
                  formatNumber(row.required_m3, 1),
                  formatNumber(row.produced_m3, 1),
                  formatNumber(row.balance_m3),
                ],
              }))}
              footer={[
                'Total',
                formatNumber(map.sawmill.reduce((sum, row) => sum + row.required_m3, 0)),
                formatNumber(map.sawmill.reduce((sum, row) => sum + row.produced_m3, 0)),
                formatNumber(map.sawmill.reduce((sum, row) => sum + row.balance_m3, 0)),
              ]}
            />
          </div>
        </>
      )}
    </article>
  )
}

function SummaryTable({
  title,
  unit,
  columns,
  rows,
  footer,
}: {
  title: string
  unit: string
  columns: string[]
  rows: Array<{ key: string; late: boolean; cells: string[] }>
  footer: string[]
}) {
  return (
    <section className="break-inside-avoid overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th colSpan={columns.length} className={cn(CELL, 'text-sm font-bold')}>
              {title} <span className="font-normal text-muted-foreground">({unit})</span>
            </th>
          </tr>
          <tr>
            {columns.map((column) => (
              <th key={column} className={cn(HEAD, 'border border-black/20')}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className={cn(row.late && LATE_ROW)}>
              {row.cells.map((cell, index) => (
                <td key={index} className={index === 0 ? cn(CELL, 'font-semibold') : NUM}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          <tr>
            {footer.map((cell, index) => (
              <td
                key={index}
                className={
                  index === 0
                    ? 'px-1.5 text-right font-semibold'
                    : cn(NUM, 'bg-[#4f7a73] font-semibold text-white')
                }
              >
                {cell}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </section>
  )
}
