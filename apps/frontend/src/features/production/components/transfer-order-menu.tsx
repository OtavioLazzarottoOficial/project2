import { useQuery } from '@tanstack/react-query'
import { ArrowRightLeftIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { ProductionOrder } from '../production-api'
import { machinesQuery } from '../production-queries'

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
      className="gap-1 border-border font-sans text-muted-foreground"
      title="Movida manualmente pelo PCP. Reimportar o PDF não desfaz a troca; mova de volta para desfazer."
    >
      <ArrowRightLeftIcon className="size-3" aria-hidden />
      {from ? `Veio da ${from}` : 'Movida de máquina'}
    </Badge>
  )
}
