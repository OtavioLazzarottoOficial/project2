import { formatCalendarDate, formatClock, formatNumber } from '@repo/shared/format'
import { ListOrderedIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
import type { PlanDayView, PlanMode } from '../daily-plan'
import { dayOrderRequest, sequenceRows, sortByPriority } from '../day-sequence'
import { weekdayName } from '../plan-format'
import { useReorderQueue } from '../production-queries'

interface DaySequenceProps {
  day: PlanDayView
  isLateDay: boolean
  referenceDate: string
  mode: PlanMode
}

/** Botão "Definir sequência": o PCP digita a ordem das OPs do dia (1, 2, 3…). */
export function DaySequenceButton(props: DaySequenceProps) {
  const [open, setOpen] = useState(false)
  const count = sequenceRows(props.day, props.isLateDay).length

  if (count < 2) return null

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={(event) => {
          event.stopPropagation()
          setOpen(true)
        }}
        title="Digitar a ordem das OPs deste dia"
      >
        <ListOrderedIcon aria-hidden />
        Definir sequência
      </Button>
      {open && <DaySequenceDialog {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

function DaySequenceDialog({
  day,
  isLateDay,
  referenceDate,
  mode,
  onClose,
}: DaySequenceProps & { onClose: () => void }) {
  const rows = sequenceRows(day, isLateDay)
  const [values, setValues] = useState(() => rows.map((_, index) => String(index + 1)))
  const reorder = useReorderQueue()
  const priorities = values.map(Number)
  const invalid = values.some(
    (value, index) => value === '' || !Number.isInteger(priorities[index]) || priorities[index] < 1,
  )
  const repeated = !invalid && new Set(priorities).size !== priorities.length
  const preview = invalid ? rows : sortByPriority(rows, priorities)
  const request = dayOrderRequest(
    preview.map((row) => row.order),
    { date: day.date, referenceDate, mode, isLateDay },
  )
  const changed = preview.some((row, index) => row !== rows[index])

  function save() {
    const machineId = rows[0]?.order.machine_id

    if (!machineId || invalid) return

    reorder.mutate(
      { machineId, ...request },
      {
        onSuccess: () => {
          toast.success(`Sequência de ${formatCalendarDate(day.date)} salva.`)
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="flex max-h-[90vh] flex-col sm:max-w-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>
            Sequência de {weekdayName(day.date)}, {formatCalendarDate(day.date)}
          </DialogTitle>
          <DialogDescription>
            Digite a ordem de cada OP (1 = primeira a fazer). As OPs deste dia trocam de lugar entre
            si; as dos outros dias não mudam.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Nova ordem</TableHead>
                <TableHead className="w-16 text-center">Atual</TableHead>
                <TableHead>OP</TableHead>
                <TableHead>Componente</TableHead>
                <TableHead className="text-right">Peças</TableHead>
                <TableHead className="text-right">Tempo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={row.order.id}>
                  <TableCell>
                    <Input
                      type="number"
                      min={1}
                      max={rows.length}
                      inputMode="numeric"
                      aria-label={`Nova ordem da OP ${row.order.number}`}
                      className="h-8 w-16 tabular-nums"
                      value={values[index]}
                      onFocus={(event) => event.currentTarget.select()}
                      onChange={(event) =>
                        setValues((current) =>
                          current.map((value, i) => (i === index ? event.target.value : value)),
                        )
                      }
                    />
                  </TableCell>
                  <TableCell className="text-center text-muted-foreground tabular-nums">
                    {index + 1}º
                  </TableCell>
                  <TableCell className="font-mono text-xs">{row.order.number}</TableCell>
                  <TableCell className="max-w-64 truncate" title={row.order.component}>
                    {row.order.component}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(row.quantity, 0)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatClock(row.setup_seconds + row.production_seconds)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="grid gap-1 text-sm" aria-live="polite">
          {invalid ? (
            <p className="text-destructive">Use números inteiros a partir de 1 em todas as OPs.</p>
          ) : (
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">Nova ordem: </span>
              {preview.map((row) => row.order.number).join(' → ')}
            </p>
          )}
          {repeated && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Há números repetidos: entre elas vale a ordem atual.
            </p>
          )}
          {request.pin && (
            <p className="text-xs text-muted-foreground">
              {request.pin.order_ids.length} OP(s) com entrega em outro dia ficam fixadas neste dia
              para a ordem valer no plano.
            </p>
          )}
          {reorder.error && <p className="text-destructive">{getErrorMessage(reorder.error)}</p>}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={invalid || !changed || reorder.isPending}>
            {reorder.isPending ? 'Salvando…' : 'Salvar sequência'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
