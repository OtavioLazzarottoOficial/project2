import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleSlashIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { PreviousActivityStatus } from '../production-api'

const STATUS: Record<
  PreviousActivityStatus,
  { label: string; hint: string; className: string; Icon: typeof CheckCircle2Icon }
> = {
  LIBERADA: {
    label: 'Liberada',
    hint: 'A atividade anterior já tem peças para todo o saldo.',
    className: 'bg-ok-soft text-ok-fg',
    Icon: CheckCircle2Icon,
  },
  PARCIAL: {
    label: 'Parcial',
    hint: 'A atividade anterior ainda não tem peças para todo o saldo.',
    className: 'bg-warn-soft text-warn-fg',
    Icon: CircleDashedIcon,
  },
  BLOQUEADA: {
    label: 'Bloqueada',
    hint: 'A atividade anterior ainda não produziu peças.',
    className: 'bg-late-soft text-late-fg',
    Icon: CircleSlashIcon,
  },
}

/** Status da atividade anterior (RN-009) com a quantidade disponível. */
export function PreviousActivityBadge({
  status,
  quantity,
}: {
  status: PreviousActivityStatus
  quantity: number
}) {
  const { label, hint, className, Icon } = STATUS[status]

  return (
    <Badge className={cn('gap-1', className)} title={hint}>
      <Icon aria-hidden />
      {label} · {quantity.toLocaleString('pt-BR')}
    </Badge>
  )
}

export function LateBadge() {
  return (
    <Badge variant="destructive" title="Data de entrega já passou e ainda há saldo.">
      <AlertTriangleIcon aria-hidden />
      Atrasada
    </Badge>
  )
}
