import { formatClock, formatNumber } from '@repo/shared/format'
import { TimerIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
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
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { getErrorMessage } from '@/lib/api-client'
import { formatPieceTime } from '../format-piece-time'
import {
  PROCESS_TIME_SOURCES,
  type ProcessTime,
  type ProcessTimeSource,
  type ProcessTimeValues,
  useUpdateOrderTimes,
  useUpdateProcessTime,
} from '../process-times-api'
import type { QueueOrder } from '../production-api'
import { formatDurationInput, parseDurationInput } from '../time-input'

interface TimesDraft {
  setup: string
  cycle: string
  pieces: string
  source: ProcessTimeSource
  notes: string
}

/** Lê o rascunho; devolve os valores ou a mensagem do primeiro campo inválido. */
function readDraft(draft: TimesDraft): { values: ProcessTimeValues } | { error: string } {
  const setup = parseDurationInput(draft.setup)
  const cycle = parseDurationInput(draft.cycle)
  const pieces = Number(draft.pieces)

  if (setup === null) return { error: 'Setup inválido: use HH:MM:SS ou segundos.' }
  if (cycle === null || cycle <= 0)
    return { error: 'Tempo de ciclo inválido: use HH:MM:SS ou segundos (maior que zero).' }
  if (!Number.isInteger(pieces) || pieces < 1)
    return { error: 'Peças por ciclo deve ser um número inteiro a partir de 1.' }

  return {
    values: {
      setup_seconds: setup,
      cycle_seconds: cycle,
      pieces_per_cycle: pieces,
      source: draft.source,
      notes: draft.notes.trim() || null,
    },
  }
}

/** Campos de setup, ciclo, peças por ciclo, origem e observação. */
function TimesFields({
  draft,
  onChange,
}: {
  draft: TimesDraft
  onChange: (draft: TimesDraft) => void
}) {
  const id = useId()
  const set = (patch: Partial<TimesDraft>) => onChange({ ...draft, ...patch })

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-setup`}>Setup</Label>
        <Input
          id={`${id}-setup`}
          inputMode="decimal"
          placeholder="00:15:00"
          value={draft.setup}
          onChange={(event) => set({ setup: event.target.value })}
          className="tabular-nums"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-cycle`}>Tempo de ciclo</Label>
        <Input
          id={`${id}-cycle`}
          inputMode="decimal"
          placeholder="00:00:30"
          value={draft.cycle}
          onChange={(event) => set({ cycle: event.target.value })}
          className="tabular-nums"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-pieces`}>Peças por ciclo</Label>
        <Input
          id={`${id}-pieces`}
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          value={draft.pieces}
          onChange={(event) => set({ pieces: event.target.value })}
          className="tabular-nums"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-source`}>Origem</Label>
        <Select
          value={draft.source}
          onValueChange={(value) => set({ source: value as ProcessTimeSource })}
        >
          <SelectTrigger id={`${id}-source`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(PROCESS_TIME_SOURCES).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor={`${id}-notes`}>Observação</Label>
        <Textarea
          id={`${id}-notes`}
          rows={1}
          placeholder="Ex.: cronometrado com o operador João, ferramenta nova"
          value={draft.notes}
          onChange={(event) => set({ notes: event.target.value })}
        />
      </div>
    </div>
  )
}

/** Tempo por peça calculado (ciclo ÷ peças). */
function PieceTime({ values }: { values: ProcessTimeValues | null }) {
  return (
    <p className="text-sm text-muted-foreground">
      Tempo por peça:{' '}
      <span className="font-semibold text-foreground tabular-nums">
        {values ? formatPieceTime(values.cycle_seconds / values.pieces_per_cycle) : '—'}
      </span>{' '}
      (ciclo ÷ peças por ciclo)
    </p>
  )
}

/**
 * Editar tempos da OP no sequenciamento: o plano recalcula na hora. Pode
 * aplicar às outras OPs do mesmo componente na máquina e gravar no banco de
 * tempos (para usar depois em outras OPs).
 */
export function EditOrderTimesDialog({
  order,
  sameComponentCount,
  onClose,
}: {
  order: QueueOrder
  /** Outras OPs pendentes do mesmo componente nesta máquina. */
  sameComponentCount: number
  onClose: () => void
}) {
  const [draft, setDraft] = useState<TimesDraft>(() => ({
    setup: formatDurationInput(order.setup_seconds),
    cycle: formatDurationInput(order.piece_seconds * order.pieces_per_cycle),
    pieces: String(order.pieces_per_cycle),
    source: 'CRONOMETRADO',
    notes: '',
  }))
  const [applyToSame, setApplyToSame] = useState(sameComponentCount > 0)
  const [saveToLibrary, setSaveToLibrary] = useState(true)
  const update = useUpdateOrderTimes()
  const parsed = readDraft(draft)
  const values = 'values' in parsed ? parsed.values : null
  const newPiece = values ? values.cycle_seconds / values.pieces_per_cycle : null
  const newProduction = newPiece === null ? null : Math.round(order.balance_qty * newPiece)

  function save() {
    if (!values) return

    update.mutate(
      {
        orderId: order.id,
        ...values,
        apply_to_same_component: applyToSame,
        save_to_library: saveToLibrary,
      },
      {
        onSuccess: ({ updated, saved_to_library }) => {
          toast.success(
            `Tempos de ${updated} OP(s) atualizados${saved_to_library ? ' e gravados no banco de tempos' : ''}.`,
          )
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl" onClick={(event) => event.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>Tempos da OP {order.number}</DialogTitle>
          <DialogDescription>
            {order.component} · ERP/atual: setup {formatClock(order.setup_seconds)}, peça{' '}
            {formatPieceTime(order.piece_seconds)}, {order.pieces_per_cycle} pç/ciclo
          </DialogDescription>
        </DialogHeader>

        <TimesFields draft={draft} onChange={setDraft} />
        <PieceTime values={values} />

        <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Produção do saldo hoje</p>
            <p className="font-semibold tabular-nums">{formatClock(order.production_seconds)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Com os tempos novos</p>
            <p className="font-semibold tabular-nums">
              {newProduction === null ? '—' : formatClock(newProduction)}
            </p>
          </div>
          <p className="col-span-2 text-xs text-muted-foreground tabular-nums">
            {formatNumber(order.balance_qty, 0)} peças de saldo × tempo por peça (o setup entra à parte no plano do dia).
          </p>
        </div>

        <div className="grid gap-2 text-sm">
          {sameComponentCount > 0 && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={applyToSame}
                onChange={(event) => setApplyToSame(event.target.checked)}
              />
              Aplicar também às outras {sameComponentCount} OP(s) do componente{' '}
              {order.component_code} nesta máquina
            </label>
          )}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={saveToLibrary}
              onChange={(event) => setSaveToLibrary(event.target.checked)}
            />
            Gravar no banco de tempos (componente {order.component_code} nesta máquina)
          </label>
          <p className="text-xs text-muted-foreground">
            Reimportar o PDF não sobrescreve tempos ajustados aqui.
          </p>
        </div>

        {'error' in parsed && <p className="text-sm text-destructive">{parsed.error}</p>}
        {update.error && (
          <p className="text-sm text-destructive">{getErrorMessage(update.error)}</p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={!values || update.isPending}>
            {update.isPending ? 'Salvando…' : 'Salvar tempos'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Corrigir um registro do banco de tempos (não altera OPs já sequenciadas). */
export function EditProcessTimeDialog({
  time,
  machineName,
  onClose,
}: {
  time: ProcessTime
  machineName: string
  onClose: () => void
}) {
  const [draft, setDraft] = useState<TimesDraft>(() => ({
    setup: formatDurationInput(time.setup_seconds),
    cycle: formatDurationInput(time.cycle_seconds),
    pieces: String(time.pieces_per_cycle),
    source: time.source,
    notes: time.notes ?? '',
  }))
  const update = useUpdateProcessTime()
  const parsed = readDraft(draft)
  const values = 'values' in parsed ? parsed.values : null

  function save() {
    if (!values) return

    update.mutate(
      { id: time.id, ...values },
      {
        onSuccess: () => {
          toast.success(`Tempo do componente ${time.component_code} atualizado.`)
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {time.component_code} · {machineName}
          </DialogTitle>
          <DialogDescription>{time.component}</DialogDescription>
        </DialogHeader>
        <TimesFields draft={draft} onChange={setDraft} />
        <PieceTime values={values} />
        <p className="text-xs text-muted-foreground">
          Muda só o banco de tempos. Para aplicar numa OP, use “Editar tempos” no sequenciamento.
        </p>
        {'error' in parsed && <p className="text-sm text-destructive">{parsed.error}</p>}
        {update.error && (
          <p className="text-sm text-destructive">{getErrorMessage(update.error)}</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={!values || update.isPending}>
            {update.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Indica que a OP usa tempos ajustados pelo PCP (não os do ERP). */
export function OwnTimesBadge({ order }: { order: QueueOrder }) {
  if (!order.times_overridden) return null

  return (
    <Badge
      variant="outline"
      className="gap-1 font-sans text-muted-foreground"
      title="Tempos ajustados pelo PCP; reimportar o PDF não sobrescreve"
    >
      <TimerIcon className="size-3" aria-hidden />
      Tempo próprio
    </Badge>
  )
}
