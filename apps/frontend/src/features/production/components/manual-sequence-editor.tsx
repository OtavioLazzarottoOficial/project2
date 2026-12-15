import { formatCalendarDate, formatClock, formatNumber } from '@repo/shared/format'
import { ArrowDownUpIcon, SaveIcon, Undo2Icon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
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
import { getErrorMessage } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import {
  initialRows,
  isDirty,
  type ManualRow,
  manualItems,
  rowError,
  sortRows,
} from '../manual-sequence'
import type { QueueOrder } from '../production-api'
import { useManualSequence } from '../production-queries'

const short = (date: string) => formatCalendarDate(date).slice(0, 5)

/**
 * Sequenciamento digitado na mão: para cada OP da máquina, a ordem (1, 2, 3…)
 * e o dia em que vai rodar (vazio = automático, pela entrega). Salva tudo de
 * uma vez; o plano diário e os cards passam a seguir o que foi digitado.
 */
export function ManualSequenceEditor({
  machineId,
  orders,
  referenceDate,
}: {
  machineId: string
  orders: QueueOrder[]
  referenceDate: string
}) {
  // A key no pai reinicia a tela quando a fila salva muda.
  const [rows, setRows] = useState<ManualRow[]>(() => initialRows(orders))
  const save = useManualSequence()
  const errors = rows.map((row) => rowError(row, referenceDate))
  const invalid = errors.some(Boolean)
  const dirty = isDirty(rows, orders)
  const positions = rows.map((row) => row.position.trim())
  const repeated = new Set(positions.filter((value, index) => positions.indexOf(value) !== index))

  function change(index: number, patch: Partial<ManualRow>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  function submit() {
    if (invalid) return

    save.mutate(
      { machineId, items: manualItems(rows) },
      {
        onSuccess: () => {
          setRows(sortRows(rows))
          toast.success('Sequência salva. O plano diário segue a ordem e os dias digitados.')
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Digite a <span className="font-medium text-foreground">ordem</span> de cada OP e, se
          quiser, o <span className="font-medium text-foreground">dia</span> em que ela vai rodar.
          Dia em branco = automático (pela entrega). Números repetidos mantêm a ordem atual entre si.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => setRows(sortRows(rows))} disabled={invalid}>
            <ArrowDownUpIcon aria-hidden />
            Reordenar pelos números
          </Button>
          <Button
            variant="outline"
            onClick={() => setRows(initialRows(orders))}
            disabled={!dirty || save.isPending}
          >
            <Undo2Icon aria-hidden />
            Desfazer
          </Button>
          <Button onClick={submit} disabled={!dirty || invalid || save.isPending}>
            <SaveIcon aria-hidden />
            {save.isPending ? 'Salvando…' : 'Salvar sequência'}
          </Button>
        </div>
      </div>

      {save.error && <p className="text-sm text-destructive">{getErrorMessage(save.error)}</p>}
      {repeated.size > 0 && (
        <p className="text-xs text-warn-fg">
          Ordem repetida ({[...repeated].join(', ')}): entre elas vale a ordem atual da tela.
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Ordem</TableHead>
              <TableHead className="w-44">Dia</TableHead>
              <TableHead>OP</TableHead>
              <TableHead>Componente</TableHead>
              <TableHead>Lote</TableHead>
              <TableHead>Entrega</TableHead>
              <TableHead className="text-right">Saldo</TableHead>
              <TableHead className="text-right">Tempo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => {
              const { order } = row
              const error = errors[index]
              const afterDue = row.date !== '' && row.date > order.due_date

              return (
                <TableRow key={order.id} className={cn(error && 'bg-late-soft')}>
                  <TableCell>
                    <Input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      aria-label={`Ordem da OP ${order.number}`}
                      aria-invalid={Boolean(error && error.startsWith('Ordem'))}
                      className="h-8 w-16 tabular-nums"
                      value={row.position}
                      onFocus={(event) => event.currentTarget.select()}
                      onChange={(event) => change(index, { position: event.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <Input
                        type="date"
                        min={referenceDate}
                        aria-label={`Dia da OP ${order.number}`}
                        className="h-8 w-40"
                        value={row.date}
                        onChange={(event) => change(index, { date: event.target.value })}
                      />
                      {error && !error.startsWith('Ordem') && (
                        <span className="text-xs text-late-fg">{error}</span>
                      )}
                      {!error && afterDue && (
                        <span className="text-xs text-warn-fg">depois da entrega</span>
                      )}
                      {!row.date && <span className="text-xs text-muted-foreground">automático</span>}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {order.number}
                    {order.manual && (
                      <span className="ml-1 font-sans text-[10px] text-muted-foreground">(manual)</span>
                    )}
                  </TableCell>
                  <TableCell className="max-w-64 truncate" title={order.component}>
                    {order.component}
                  </TableCell>
                  <TableCell className="tabular-nums">{order.lot}</TableCell>
                  <TableCell className={cn('tabular-nums', order.late && 'text-late-fg')}>
                    {short(order.due_date)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(order.balance_qty, 0)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatClock(order.effective_setup_seconds + order.production_seconds)}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
