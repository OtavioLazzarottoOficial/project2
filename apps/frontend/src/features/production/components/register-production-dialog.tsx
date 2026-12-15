import { formatClock } from '@repo/shared/format'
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
import type { ProductionOrder } from '../production-api'
import { useCorrectProduced, useRegisterProduction } from '../production-queries'

interface RegisterProductionDialogProps {
  order: ProductionOrder | null
  onClose: () => void
}

/**
 * Apontamento (RF-008) e correção do realizado. Mostra quantas peças faltam e
 * quanto tempo levam (saldo × T. para 1 PC) antes de confirmar.
 */
export function RegisterProductionDialog({ order, onClose }: RegisterProductionDialogProps) {
  if (!order) {
    return null
  }

  // A key reinicia o formulário (quantidade e erro) a cada OP aberta.
  return <RegisterProductionForm key={order.id} order={order} onClose={onClose} />
}

type Mode = 'add' | 'total'

const pieces = (value: number) => value.toLocaleString('pt-BR')

function RegisterProductionForm({
  order,
  onClose,
}: {
  order: ProductionOrder
  onClose: () => void
}) {
  const inputId = useId()
  const errorId = `${inputId}-error`
  const [mode, setMode] = useState<Mode>('add')
  const [value, setValue] = useState(() => String(order.balance_qty))
  const register = useRegisterProduction()
  const correct = useCorrectProduced()
  const mutation = mode === 'add' ? register : correct

  const quantity = Number(value)
  const valid = value !== '' && Number.isInteger(quantity)
  const localError =
    value === ''
      ? 'Informe a quantidade.'
      : mode === 'add'
        ? !valid || quantity <= 0
          ? 'Use um número inteiro maior que zero.'
          : quantity > order.balance_qty
            ? `O saldo da OP é ${pieces(order.balance_qty)}.`
            : null
        : !valid || quantity < 0
          ? 'Use um número inteiro maior ou igual a zero.'
          : quantity > order.required_qty
            ? `O necessário da OP é ${pieces(order.required_qty)}.`
            : quantity === order.produced_qty
              ? `O realizado já é ${pieces(order.produced_qty)}.`
              : null
  const error = localError ?? (mutation.error ? getErrorMessage(mutation.error) : null)

  const newProduced = localError
    ? order.produced_qty
    : mode === 'add'
      ? order.produced_qty + quantity
      : quantity
  const remaining = Math.max(order.required_qty - newProduced, 0)
  const remainingSeconds = Math.round(remaining * order.piece_seconds)

  function switchMode(next: Mode) {
    setMode(next)
    setValue(String(next === 'add' ? order.balance_qty : order.produced_qty))
    register.reset()
    correct.reset()
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()

    if (localError) {
      return
    }

    const onSuccess = ({ order: updated }: { order: ProductionOrder }) => {
      toast.success(
        updated.completed
          ? `OP ${updated.number} concluída.`
          : `Realizado ${pieces(updated.produced_qty)}. Faltam ${pieces(updated.balance_qty)} peças (${formatClock(updated.production_seconds)}).`,
      )
      onClose()
    }

    if (mode === 'add') {
      register.mutate({ orderId: order.id, quantity }, { onSuccess })
    } else {
      correct.mutate({ orderId: order.id, producedQty: quantity }, { onSuccess })
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Apontar produção — OP {order.number}</DialogTitle>
            <DialogDescription>
              {order.component} · Necessário {pieces(order.required_qty)}, já realizado{' '}
              {pieces(order.produced_qty)}.
            </DialogDescription>
          </DialogHeader>

          <fieldset className="inline-flex w-fit rounded-lg border bg-muted p-0.5">
            <legend className="sr-only">Tipo de lançamento</legend>
            {(
              [
                ['add', 'Somar produção'],
                ['total', 'Corrigir realizado'],
              ] as const
            ).map(([option, label]) => (
              <Button
                key={option}
                type="button"
                size="sm"
                aria-pressed={mode === option}
                variant={mode === option ? 'default' : 'ghost'}
                onClick={() => switchMode(option)}
              >
                {label}
              </Button>
            ))}
          </fieldset>

          <div className="grid gap-1.5">
            <Label htmlFor={inputId}>
              {mode === 'add' ? 'Quantidade produzida agora' : 'Total realizado da OP'}
            </Label>
            <Input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={mode === 'add' ? 1 : 0}
              max={mode === 'add' ? order.balance_qty : order.required_qty}
              step={1}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              aria-invalid={Boolean(error)}
              aria-describedby={errorId}
              className="h-12 text-lg"
            />
            <p
              id={errorId}
              className="text-sm text-muted-foreground"
              role={error ? 'alert' : undefined}
            >
              {error ? (
                <span className="text-destructive">{error}</span>
              ) : mode === 'add' ? (
                `Saldo disponível: ${pieces(order.balance_qty)} peças.`
              ) : (
                'Pode ser menor que o atual (ex.: apontou 1.000 e fez 800). O saldo volta para a fila.'
              )}
            </p>
          </div>

          <div
            className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/40 p-3 text-sm"
            aria-live="polite"
          >
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground">Faltam produzir</span>
              <span className="text-lg font-semibold tabular-nums">{pieces(remaining)} pç</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground">Tempo restante</span>
              <span className="text-lg font-semibold tabular-nums">
                {formatClock(remainingSeconds)}
              </span>
            </div>
            <p className="col-span-2 text-xs text-muted-foreground tabular-nums">
              {pieces(remaining)} × {formatPieceTime(order.piece_seconds)} por peça, sem setup.
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={Boolean(localError) || mutation.isPending}>
              {mutation.isPending
                ? 'Salvando…'
                : mode === 'add'
                  ? 'Confirmar apontamento'
                  : 'Salvar realizado'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
