import { ThumbsDownIcon, ThumbsUpIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { LotConference } from '../lot-conference'
import { useConfirmLot } from '../lot-schedules-api'

/**
 * Joinha (dar ok no lote) e negativo (tirar o ok). O ok deixa o lote verde
 * mesmo que o sequenciamento ainda mostre saldo (ex.: faltou apontar).
 */
export function LotConfirmButtons({
  item,
  size = 'sm',
}: {
  item: Pick<LotConference, 'line' | 'lot' | 'confirmed'>
  size?: 'sm' | 'icon-sm'
}) {
  const confirm = useConfirmLot()
  const pendingValue = confirm.isPending ? confirm.variables?.confirmed : undefined
  const confirmed = pendingValue ?? item.confirmed

  function set(value: boolean) {
    confirm.mutate(
      { line: item.line, lot: item.lot, confirmed: value },
      {
        onSuccess: () =>
          toast.success(
            value ? `Lote ${item.lot} marcado como ok.` : `Ok do lote ${item.lot} removido.`,
          ),
      },
    )
  }

  const compact = size === 'icon-sm'

  return (
    <div className="inline-flex items-center gap-1">
      <Button
        type="button"
        size={compact ? 'icon' : 'sm'}
        variant={confirmed ? 'default' : 'outline'}
        className={cn(
          compact && 'size-7',
          confirmed && 'bg-emerald-600 text-white hover:bg-emerald-700',
        )}
        aria-pressed={confirmed}
        disabled={confirm.isPending || confirmed}
        onClick={() => set(true)}
        aria-label={`Dar ok no lote ${item.lot}`}
        title={confirmed ? 'Lote com ok do PCP' : 'Dar ok: a usinagem deste lote está certa'}
      >
        <ThumbsUpIcon aria-hidden />
        {!compact && (confirmed ? 'Ok' : 'Dar ok')}
      </Button>
      {confirmed && (
        <Button
          type="button"
          size={compact ? 'icon' : 'sm'}
          variant="outline"
          className={cn(compact && 'size-7')}
          disabled={confirm.isPending}
          onClick={() => set(false)}
          aria-label={`Tirar o ok do lote ${item.lot}`}
          title="Tirar o ok do lote"
        >
          <ThumbsDownIcon aria-hidden />
          {!compact && 'Tirar ok'}
        </Button>
      )}
    </div>
  )
}
