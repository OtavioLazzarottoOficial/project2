import { formatNumber } from '@repo/shared/format'
import { cn } from '@/lib/utils'
import { hours } from '../plan-format'
import type { FactoryCapacity } from '../production-api'

/**
 * Ocupação do dia sobre as horas do turno (ex.: 8,8 h): os primeiros 80% são
 * a máquina produzindo peças, enchidos pelo sequenciamento; os 20% restantes
 * são a reserva (setups, ida ao banheiro, máquina parada), que não recebe OPs.
 */
export function OccupancyBar({
  usedSeconds,
  capacity,
  label,
  compact = false,
  showLegend = true,
}: {
  usedSeconds: number
  capacity: FactoryCapacity
  /** Para leitores de tela, ex.: "Ocupação de 01/12/2026". */
  label: string
  compact?: boolean
  /** Linha "Peças 80% · Reserva 20%" embaixo da barra. */
  showLegend?: boolean
}) {
  const shiftSeconds = capacity.daily_hours * 3600
  const productive = Math.min(1, Math.max(0, capacity.efficiency))
  const reservePercent = Math.round((1 - productive) * 100)
  const productivePercent = 100 - reservePercent
  const fill = capacity.daily_seconds > 0 ? Math.min(1, usedSeconds / capacity.daily_seconds) : 0
  const load = Math.round(fill * 100)
  const reserveSeconds = Math.max(0, shiftSeconds - capacity.daily_seconds)

  return (
    <div className={cn('flex flex-col gap-1', compact && 'w-40')}>
      {!compact && (
        <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
          <span>Ocupação</span>
          <span>
            {hours(usedSeconds)} de {hours(capacity.daily_seconds)} ({load}%)
          </span>
        </div>
      )}
      <meter
        className="sr-only"
        min={0}
        max={100}
        value={load}
        aria-label={label}
        aria-valuetext={`${hours(usedSeconds)} de ${hours(capacity.daily_seconds)} de produção (${load}%); ${reservePercent}% de reserva`}
      />
      <div
        aria-hidden
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-background ring-1 ring-border"
        title={`${formatNumber(capacity.daily_hours, 1)} h de turno: ${productivePercent}% produção (${hours(capacity.daily_seconds)}) + ${reservePercent}% reserva (${hours(reserveSeconds)}) para setups, banheiro e paradas`}
      >
        <div className="h-full bg-muted" style={{ width: `${productivePercent}%` }}>
          <div
            className={cn('h-full', load >= 100 ? 'bg-primary' : 'bg-primary/85')}
            style={{ width: `${fill * 100}%` }}
          />
        </div>
        <div
          className="h-full border-l-2 border-background bg-[repeating-linear-gradient(135deg,var(--color-warn-border)_0_3px,var(--color-warn-soft)_3px_6px)]"
          style={{ width: `${reservePercent}%` }}
        />
      </div>
      {!compact && showLegend && (
        <div className="flex justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
          <span>Peças {productivePercent}%</span>
          <span className="text-warn-fg">
            Reserva {reservePercent}% · {hours(reserveSeconds)}
          </span>
        </div>
      )}
    </div>
  )
}
