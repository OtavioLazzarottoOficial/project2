import { PlusIcon } from 'lucide-react'
import { useId, useState } from 'react'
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
import { Label } from '@/components/ui/label'
import { getErrorMessage } from '@/lib/api-client'
import { formatPieceTime } from '../format-piece-time'
import { useCreateOrder } from '../production-queries'
import { parseDurationInput } from '../time-input'
import { type NewOrderDraft as Draft, readNewOrder } from '../new-order'

/** Botão "Nova OP": cadastra uma OP digitada na mão na fila da máquina. */
export function NewOrderButton({
  machineId,
  machineName,
  referenceDate,
}: {
  machineId: string | undefined
  machineName: string | undefined
  referenceDate: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} disabled={!machineId}>
        <PlusIcon aria-hidden />
        Nova OP
      </Button>
      {open && machineId && (
        <NewOrderDialog
          machineId={machineId}
          machineName={machineName ?? ''}
          referenceDate={referenceDate}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

function NewOrderDialog({
  machineId,
  machineName,
  referenceDate,
  onClose,
}: {
  machineId: string
  machineName: string
  referenceDate: string
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<Draft>({
    number: '',
    product: '',
    lot: '',
    component: '',
    dimensions: '',
    gauge: '',
    schedule_date: referenceDate,
    due_date: '',
    required_qty: '',
    previous_activity_qty: '',
    pieces_per_cycle: '1',
    setup: '',
    piece: '',
  })
  const [submitted, setSubmitted] = useState(false)
  const create = useCreateOrder()
  const parsed = readNewOrder(draft, machineId)
  const errors = submitted && 'errors' in parsed ? parsed.errors : {}
  const piece = parseDurationInput(draft.piece)

  function field(
    key: keyof Draft,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
    className = '',
  ) {
    return (
      <div className={`grid gap-1.5 ${className}`}>
        <Label htmlFor={`${id}-${key}`}>{label}</Label>
        <Input
          id={`${id}-${key}`}
          value={draft[key]}
          onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
          aria-invalid={Boolean(errors[key])}
          {...props}
        />
        {errors[key] && <p className="text-xs text-destructive">{errors[key]}</p>}
      </div>
    )
  }

  function save(event: React.FormEvent) {
    event.preventDefault()
    setSubmitted(true)

    if (!('input' in parsed)) return

    create.mutate(parsed.input, {
      onSuccess: ({ order }) => {
        toast.success(`OP ${order.number} cadastrada no fim da fila de ${machineName}.`)
        onClose()
      },
    })
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <form onSubmit={save} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Nova OP — {machineName}</DialogTitle>
            <DialogDescription>
              OP digitada na mão. Entra no fim da fila; depois você ajusta a ordem e o dia. Se o PDF
              trouxer a mesma OP, ela é atualizada.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-4">
            {field('number', 'OP', { placeholder: '42048236', inputMode: 'numeric' })}
            {field('lot', 'Lote', { placeholder: '1144' })}
            {field('product', 'Produto', { placeholder: '8190 - Espelho 2000x1015mm' }, 'sm:col-span-2')}
            {field('component', 'Componente', { placeholder: '734224 - Montante lateral' }, 'sm:col-span-2')}
            {field('dimensions', 'Dimensões (C x L x E)', { placeholder: '1880 x 60 x 29 mm' })}
            {field('gauge', 'Bitola (opcional)', { placeholder: 'Ripa 73x32mm' })}
            {field('schedule_date', 'Programação', { type: 'date' })}
            {field('due_date', 'Entrega', { type: 'date' })}
            {field('required_qty', 'Necessário', { type: 'number', min: 1, inputMode: 'numeric' })}
            {field('previous_activity_qty', 'Atv. anterior', {
              type: 'number',
              min: 0,
              inputMode: 'numeric',
              placeholder: 'igual ao necessário',
            })}
            {field('setup', 'Setup', { placeholder: '00:15:00', inputMode: 'decimal' })}
            {field('piece', 'Tempo por peça', { placeholder: '00:00:20', inputMode: 'decimal' })}
            {field('pieces_per_cycle', 'Peças por ciclo', { type: 'number', min: 1, inputMode: 'numeric' })}
          </div>

          <p className="text-xs text-muted-foreground">
            Atividade anterior em branco = todas as peças liberadas.
            {piece !== null && piece > 0 && Number(draft.required_qty) > 0 && (
              <>
                {' '}
                Produção: {draft.required_qty} × {formatPieceTime(piece)}.
              </>
            )}
          </p>

          {create.error && <p className="text-sm text-destructive">{getErrorMessage(create.error)}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Salvando…' : 'Cadastrar OP'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
