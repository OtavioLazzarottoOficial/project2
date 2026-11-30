import { cn } from '@/lib/utils'
import type { LotStatus } from '../lot-conference'
import { STATUS } from '../lot-status'

/** Selo da situação do lote na conferência da usinagem. */
export function LotStatusBadge({ status }: { status: LotStatus }) {
  const meta = STATUS[status]
  const Icon = meta.icon

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium',
        meta.tone,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {meta.label}
    </span>
  )
}
