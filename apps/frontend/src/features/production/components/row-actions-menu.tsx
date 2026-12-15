import { useQuery } from '@tanstack/react-query'
import {
  ArrowRightLeftIcon,
  CalendarDaysIcon,
  EllipsisIcon,
  TimerIcon,
  Trash2Icon,
  Undo2Icon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { QueueOrder } from '../production-api'
import { machinesQuery, queueQuery, useDeleteOrder, useTransferOrder } from '../production-queries'
import { EditOrderTimesDialog } from './edit-times-dialog'
import { PlanDayDialog } from './plan-day-dialog'

/**
 * Ações secundárias da OP num menu "⋯": editar tempos, fazer em outro dia e
 * mover para outra máquina (e excluir OP digitada). "Apontar" fica visível na linha; o resto não polui a tabela.
 */
export function RowActionsMenu({
  order,
  currentDate,
  referenceDate,
}: {
  order: QueueOrder
  /** Dia em que a OP está no plano. */
  currentDate: string
  referenceDate: string
}) {
  const [planning, setPlanning] = useState(false)
  const [editingTimes, setEditingTimes] = useState(false)
  const queue = useQuery({ ...queueQuery(order.machine_id), enabled: editingTimes })
  const sameComponentCount = (queue.data?.orders ?? []).filter(
    (item) =>
      item.id !== order.id && item.component_code === order.component_code && item.balance_qty > 0,
  ).length
  const { data: machines = [] } = useQuery(machinesQuery())
  const transfer = useTransferOrder()
  const remove = useDeleteOrder()

  function removeOrder() {
    if (!window.confirm(`Excluir a OP ${order.number}, digitada na mão? Não dá para desfazer.`))
      return

    remove.mutate(order.id, {
      onSuccess: () => toast.success(`OP ${order.number} excluída.`),
    })
  }
  const others = machines.filter((machine) => machine.id !== order.machine_id)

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
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            aria-label={`Mais ações da OP ${order.number}`}
            title="Mais ações"
          >
            <EllipsisIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuLabel>OP {order.number}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setEditingTimes(true)}>
            <TimerIcon aria-hidden />
            Editar tempos…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setPlanning(true)}>
            <CalendarDaysIcon aria-hidden />
            Fazer em outro dia…
          </DropdownMenuItem>
          {others.length > 0 && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={transfer.isPending}>
                <ArrowRightLeftIcon aria-hidden />
                Mover para máquina
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="min-w-56">
                {others.map((machine) => {
                  const isErpMachine = machine.id === order.original_machine_id

                  return (
                    <DropdownMenuItem
                      key={machine.id}
                      onSelect={() => moveTo(machine.id, machine.name)}
                    >
                      {isErpMachine && <Undo2Icon aria-hidden />}
                      {machine.name}
                      {isErpMachine && (
                        <span className="ml-auto text-xs text-muted-foreground">do ERP</span>
                      )}
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          {order.manual && order.produced_qty === 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={removeOrder}>
                <Trash2Icon aria-hidden />
                Excluir OP
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {editingTimes && (
        <EditOrderTimesDialog
          order={order}
          sameComponentCount={sameComponentCount}
          onClose={() => setEditingTimes(false)}
        />
      )}
      {planning && (
        <PlanDayDialog
          order={order}
          currentDate={currentDate}
          referenceDate={referenceDate}
          onClose={() => setPlanning(false)}
        />
      )}
    </>
  )
}
