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
import type { ProductionOrder } from '../production-api'
import { useRegisterProduction } from '../production-queries'

interface RegisterProductionDialogProps {
  order: ProductionOrder | null
  onClose: () => void
}

/** Apontamento (RF-008): quantidade inteira entre 1 e o saldo da OP. */
export function RegisterProductionDialog({ order, onClose }: RegisterProductionDialogProps) {
  if (!order) {
    return null
  }

  // A key reinicia o formulário (quantidade e erro) a cada OP aberta.
  return <RegisterProductionForm key={order.id} order={order} onClose={onClose} />
}

function RegisterProductionForm({
  order,
  onClose,
}: {
  order: ProductionOrder
  onClose: () => void
}) {
  const inputId = useId()
  const errorId = `${inputId}-error`
  const [value, setValue] = useState(() => String(order.balance_qty))
  const register = useRegisterProduction()

  const quantity = Number(value)
  const localError =
    value === ''
      ? 'Informe a quantidade produzida.'
      : !Number.isInteger(quantity) || quantity <= 0
        ? 'Use um número inteiro maior que zero.'
        : quantity > order.balance_qty
          ? `O saldo da OP é ${order.balance_qty.toLocaleString('pt-BR')}.`
          : null
  const error = localError ?? (register.error ? getErrorMessage(register.error) : null)

  function submit(event: React.FormEvent) {
    event.preventDefault()

    if (localError) {
      return
    }

    register.mutate(
      { orderId: order.id, quantity },
      {
        onSuccess: ({ order: updated }) => {
          toast.success(
            updated.completed
              ? `OP ${updated.number} concluída.`
              : `Apontadas ${quantity.toLocaleString('pt-BR')} peças. Saldo: ${updated.balance_qty.toLocaleString('pt-BR')}.`,
          )
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Apontar produção — OP {order.number}</DialogTitle>
            <DialogDescription>
              {order.component} · Necessário {order.required_qty.toLocaleString('pt-BR')}, já
              realizado {order.produced_qty.toLocaleString('pt-BR')}.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-1.5">
            <Label htmlFor={inputId}>Quantidade produzida agora</Label>
            <Input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={1}
              max={order.balance_qty}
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
              ) : (
                `Saldo disponível: ${order.balance_qty.toLocaleString('pt-BR')} peças.`
              )}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={Boolean(localError) || register.isPending}>
              {register.isPending ? 'Salvando…' : 'Confirmar apontamento'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
