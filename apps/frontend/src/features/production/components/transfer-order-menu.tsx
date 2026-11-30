import { useQuery } from '@tanstack/react-query'
import { ArrowRightLeftIcon, Undo2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ProductionOrder } from '../production-api'
import { machinesQuery, useTransferOrder } from '../production-queries'

/**
 * Move a OP para a fila de outra máquina (ajuste manual do PCP). Ela entra no
 * fim da fila de destino e continua lá mesmo após reimportar o PDF.
 */
export function TransferOrderMenu({ order }: { order: ProductionOrder }) {
  const { data: machines = [] } = useQuery(machinesQuery())
  const transfer = useTransferOrder()
  const others = machines.filter((machine) => machine.id !== order.machine_id)

  if (others.length === 0) {
    return null
  }

  function moveTo(machineId: string, machineName: string) {
    transfer.mutate(
      { orderId: order.id, machineId },
      {
        onSuccess: () =>
          toast.success(`OP ${order.number} movida para ${machineName} (fim da fila).`),
      },
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          disabled={transfer.isPending}
          aria-label={`Mover OP ${order.number} para outra máquina`}
          title="Mover para outra máquina"
        >
          <ArrowRightLeftIcon aria-hidden />
          Mover
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel>Mover OP {order.number} para</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {others.map((machine) => {
          const isErpMachine = machine.id === order.original_machine_id

          return (
            <DropdownMenuItem key={machine.id} onSelect={() => moveTo(machine.id, machine.name)}>
              {isErpMachine ? <Undo2Icon aria-hidden /> : <ArrowRightLeftIcon aria-hidden />}
              {machine.name}
              {isErpMachine && (
                <span className="ml-auto text-xs text-muted-foreground">máquina do ERP</span>
              )}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Indica que o PCP moveu a OP para esta máquina, e de onde ela veio. */
export function TransferredBadge({ order }: { order: ProductionOrder }) {
  const { data: machines = [] } = useQuery(machinesQuery())

  if (!order.original_machine_id) {
    return null
  }

  const from = machines.find((machine) => machine.id === order.original_machine_id)?.name

  return (
    <Badge
      variant="outline"
      className="gap-1 border-sky-300 font-sans text-sky-800 dark:border-sky-800 dark:text-sky-300"
      title="Movida manualmente pelo PCP. Reimportar o PDF não desfaz a troca; mova de volta para desfazer."
    >
      <ArrowRightLeftIcon className="size-3" aria-hidden />
      {from ? `Veio da ${from}` : 'Movida de máquina'}
    </Badge>
  )
}
