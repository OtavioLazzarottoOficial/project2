import { formatCalendarDate } from '@repo/shared/format'
import { useQuery } from '@tanstack/react-query'
import { MessageSquareTextIcon, PencilIcon, Trash2Icon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { getErrorMessage } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import {
  DAY_NOTE_KINDS,
  type DayNote,
  type DayNoteContent,
  type DayNoteKind,
  dayNotesQuery,
  useCreateDayNote,
  useDeleteDayNote,
  useUpdateDayNote,
} from '../day-notes-api'
import type { QueueOrder } from '../production-api'

/** Formulário de observação: tipo, texto e OPs relacionadas (do dia). */
function NoteForm({
  orders,
  initial,
  submitLabel,
  pending,
  onSubmit,
  onCancel,
}: {
  orders: QueueOrder[]
  initial?: DayNoteContent
  submitLabel: string
  pending: boolean
  onSubmit: (content: DayNoteContent) => void
  onCancel?: () => void
}) {
  const id = useId()
  const [kind, setKind] = useState<DayNoteKind>(initial?.kind ?? 'OBS')
  const [text, setText] = useState(initial?.text ?? '')
  const [linked, setLinked] = useState<Set<string>>(new Set(initial?.order_ids ?? []))

  function toggle(orderId: string) {
    setLinked((current) => {
      const next = new Set(current)

      if (next.has(orderId)) next.delete(orderId)
      else next.add(orderId)

      return next
    })
  }

  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()

        if (!text.trim()) return

        onSubmit({ kind, text: text.trim(), order_ids: [...linked] })
      }}
    >
      <fieldset className="flex flex-wrap gap-1.5">
        <legend className="sr-only">Tipo da observação</legend>
        {(Object.keys(DAY_NOTE_KINDS) as DayNoteKind[]).map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={kind === value ? 'default' : 'outline'}
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
          >
            {DAY_NOTE_KINDS[value].label}
          </Button>
        ))}
      </fieldset>
      <Label htmlFor={`${id}-text`} className="sr-only">
        Observação
      </Label>
      <Textarea
        id={`${id}-text`}
        rows={2}
        placeholder="Ex.: Faltou a peça 734224 do lote 1144; aguardando pré-corte."
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {orders.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">OPs relacionadas:</span>
          {orders.map((order) => (
            <button
              key={order.id}
              type="button"
              aria-pressed={linked.has(order.id)}
              onClick={() => toggle(order.id)}
              title={order.component}
              className={cn(
                'rounded-md border px-1.5 py-0.5 font-mono transition-colors',
                linked.has(order.id)
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-accent',
              )}
            >
              {order.number}
            </button>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" size="sm" disabled={!text.trim() || pending}>
          {pending ? 'Salvando…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}

function NoteItem({
  note,
  machineId,
  orders,
}: {
  note: DayNote
  machineId: string
  orders: QueueOrder[]
}) {
  const [editing, setEditing] = useState(false)
  const update = useUpdateDayNote(machineId)
  const remove = useDeleteDayNote(machineId)
  const byId = new Map(orders.map((order) => [order.id, order]))
  const meta = DAY_NOTE_KINDS[note.kind]
  const when = new Date(note.updated_at ?? note.created_at).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })

  if (editing) {
    return (
      <li className="rounded-lg border p-3">
        <NoteForm
          orders={orders}
          initial={note}
          submitLabel="Salvar"
          pending={update.isPending}
          onCancel={() => setEditing(false)}
          onSubmit={(content) =>
            update.mutate({ id: note.id, ...content }, { onSuccess: () => setEditing(false) })
          }
        />
      </li>
    )
  }

  return (
    <li className="flex gap-3 rounded-lg border p-3 text-sm">
      <span className={cn('h-fit rounded-md px-1.5 py-0.5 text-xs font-medium', meta.tone)}>
        {meta.label}
      </span>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap">{note.text}</p>
        {note.order_ids.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-1 text-xs">
            {note.order_ids.map((orderId) => {
              const order = byId.get(orderId)

              return (
                <span
                  key={orderId}
                  className="rounded-md border px-1.5 py-0.5 font-mono text-muted-foreground"
                  title={order?.component ?? 'OP fora deste dia (concluída ou movida)'}
                >
                  {order?.number ?? 'OP fora do dia'}
                </span>
              )
            })}
          </p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">
          {note.author_name} · {when}
          {note.updated_at && ' (editada)'}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          aria-label="Editar observação"
          onClick={() => setEditing(true)}
        >
          <PencilIcon aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          aria-label="Apagar observação"
          disabled={remove.isPending}
          onClick={() => {
            if (window.confirm('Apagar esta observação?')) remove.mutate(note.id)
          }}
        >
          <Trash2Icon aria-hidden />
        </Button>
      </div>
    </li>
  )
}

/**
 * Observações do PCP sobre o sequenciamento de um dia da máquina: o que
 * faltou, o que veio a mais ou outro aviso, com as OPs do dia relacionadas.
 */
export function DayNotesPanel({
  machineId,
  date,
  orders,
}: {
  machineId: string
  date: string
  /** OPs do dia, para relacionar à observação. */
  orders: QueueOrder[]
}) {
  const { data: byDate, error } = useQuery(dayNotesQuery(machineId))
  const create = useCreateDayNote(machineId)
  const notes = byDate?.get(date) ?? []
  const [formKey, setFormKey] = useState(0)

  return (
    <section aria-label={`Observações de ${formatCalendarDate(date)}`} className="grid gap-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <MessageSquareTextIcon className="size-4 text-muted-foreground" aria-hidden />
        Observações do dia
        {notes.length > 0 && (
          <span className="text-xs font-normal text-muted-foreground">({notes.length})</span>
        )}
      </h3>
      {error && <p className="text-sm text-destructive">{getErrorMessage(error)}</p>}
      {notes.length > 0 && (
        <ul className="grid gap-2">
          {notes.map((note) => (
            <NoteItem key={note.id} note={note} machineId={machineId} orders={orders} />
          ))}
        </ul>
      )}
      <NoteForm
        key={formKey}
        orders={orders}
        submitLabel="Adicionar observação"
        pending={create.isPending}
        onSubmit={(content) =>
          create.mutate(
            { ...content, date },
            {
              onSuccess: () => {
                toast.success(`Observação adicionada em ${formatCalendarDate(date)}.`)
                setFormKey((key) => key + 1)
              },
            },
          )
        }
      />
    </section>
  )
}

/** Botão com a contagem de observações do dia; abre o painel num diálogo. */
export function DayNotesButton({
  machineId,
  date,
  orders,
}: {
  machineId: string
  date: string
  orders: QueueOrder[]
}) {
  const [open, setOpen] = useState(false)
  const { data: byDate } = useQuery(dayNotesQuery(machineId))
  const notes = byDate?.get(date) ?? []

  return (
    <>
      <Button
        size="sm"
        variant={notes.length ? 'secondary' : 'ghost'}
        onClick={(event) => {
          event.stopPropagation()
          setOpen(true)
        }}
        title={
          notes.length
            ? notes.map((note) => `${DAY_NOTE_KINDS[note.kind].label}: ${note.text}`).join('\n')
            : 'Adicionar observação sobre este dia'
        }
      >
        <MessageSquareTextIcon aria-hidden />
        {notes.length ? `${notes.length} obs.` : 'Obs.'}
      </Button>
      {open && (
        <Dialog open onOpenChange={(next) => !next && setOpen(false)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Observações de {formatCalendarDate(date)}</DialogTitle>
              <DialogDescription>
                O que faltou, o que veio a mais ou outro aviso sobre o sequenciamento deste dia.
              </DialogDescription>
            </DialogHeader>
            <DayNotesPanel machineId={machineId} date={date} orders={orders} />
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
