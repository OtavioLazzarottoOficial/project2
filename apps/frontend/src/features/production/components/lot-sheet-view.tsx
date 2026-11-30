import { formatNumber } from '@repo/shared/format'
import { SearchIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { LotConference, LotStatus } from '../lot-conference'
import type { Sector, SectorTarget } from '../lot-schedules-api'
import { listMonths, monthLabel } from '../lot-period'
import { buildLotSheet } from '../lot-sheet'
import { shortDate, statusDetail } from '../lot-status'
import { LotConfirmButtons } from './lot-confirm-buttons'
import { LotStatusBadge } from './lot-status-badge'

const ALL = 'todos'

function currentMonth() {
  const now = new Date()

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/** Cabeçalhos curtos, como na planilha. */
const SECTOR_HEADERS: Record<Sector, string> = {
  otm: 'OTM',
  pre_corte: 'Pré Corte',
  usinagem: 'Usi',
  lixacao: 'Lix',
  montagem: 'Mont',
  pintura: 'Pint',
  embalagem: 'Emb. Real',
}

const GREEN_ROW =
  'bg-emerald-100/80 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60'
const RED_ROW = 'bg-red-100/80 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/60'

/** Cor da linha: verde = lote ok; vermelho = atrasado; em dia fica sem cor. */
const ROW_TONE: Partial<Record<LotStatus, string>> = {
  confirmed: GREEN_ROW,
  completed: GREEN_ROW,
  done: GREEN_ROW,
  late: RED_ROW,
  overdue: RED_ROW,
}

/** Planilha "ok" mas ainda com saldo: só a célula Usi fica amarela. */
const DIVERGENT_USI = 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'

const CELL = 'border border-border px-2 py-1 align-middle'
const HEAD = cn(CELL, 'bg-muted font-semibold whitespace-nowrap text-left')

function SectorCell({ target, tone }: { target: SectorTarget | undefined; tone?: string }) {
  const raw = target?.raw ?? ''

  return (
    <td
      className={cn(
        CELL,
        'text-center whitespace-nowrap tabular-nums',
        target?.status === 'UNKNOWN' && raw && 'text-muted-foreground italic',
        tone,
      )}
      title={target?.status === 'DATE' && target.date ? target.date : undefined}
    >
      {raw}
    </td>
  )
}

/**
 * Conferência de lotes no formato da planilha de PCP: as linhas como foram
 * importadas, os prazos de cada setor e, à direita, quando o sequenciamento
 * termina o lote e a situação da usinagem.
 */
export function LotSheetView({ items }: { items: LotConference[] }) {
  const lines = [...new Set(items.map((item) => item.line))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  )
  const [selected, setSelected] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const monthId = useId()
  // Começa no mês atual quando há lotes com Usi nele; senão, todos os meses.
  const [month, setMonth] = useState<string | null>(() =>
    items.some((item) => item.deadline?.startsWith(currentMonth())) ? currentMonth() : null,
  )
  const line = selected && lines.includes(selected) ? selected : lines[0]
  const { rows, sectors } = buildLotSheet(items, line ?? '', { search, month })
  const months = listMonths(items.filter((item) => item.line === line).map((item) => item.deadline))

  if (month && !months.some((item) => item.month === month)) {
    months.push({ month, count: 0 })
    months.sort((a, b) => a.month.localeCompare(b.month))
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {lines.length > 1 ? (
          <fieldset className="inline-flex w-fit flex-wrap rounded-lg border bg-muted p-0.5">
            <legend className="sr-only">Planilha (linha de produção)</legend>
            {lines.map((value) => (
              <Button
                key={value}
                size="sm"
                variant={line === value ? 'default' : 'ghost'}
                aria-pressed={line === value}
                onClick={() => setSelected(value)}
              >
                {value}
              </Button>
            ))}
          </fieldset>
        ) : (
          <h2 className="font-semibold">{line}</h2>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor={monthId}>Mês (data Usi)</Label>
            <Select
              value={month ?? ALL}
              onValueChange={(value) => setMonth(value === ALL ? null : value)}
            >
              <SelectTrigger id={monthId} className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos os meses</SelectItem>
                {months.map((item) => (
                  <SelectItem key={item.month} value={item.month}>
                    {monthLabel(item.month)} ({item.count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="relative w-full sm:w-72">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              aria-label="Buscar lote ou produto"
              placeholder="Buscar lote ou produto"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-8"
            />
          </div>
        </div>
      </div>

      <div className="max-h-[75vh] overflow-auto rounded-lg border">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th
                className={cn(HEAD, 'w-10 text-center text-muted-foreground')}
                title="Linha da planilha"
              >
                #
              </th>
              <th className={HEAD}>Produto</th>
              <th className={HEAD}>Lote</th>
              <th className={cn(HEAD, 'text-right')}>QTD</th>
              {sectors.map((sector) => (
                <th
                  key={sector}
                  className={cn(HEAD, 'text-center', sector === 'usinagem' && 'bg-primary/15')}
                >
                  {SECTOR_HEADERS[sector]}
                </th>
              ))}
              <th className={cn(HEAD, 'border-l-2 border-l-primary/40')}>Seq. termina</th>
              <th className={HEAD}>Conferência</th>
              <th className={cn(HEAD, 'text-center')} title="Dar ok no lote (joinha) ou tirar o ok">
                Ok
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={sectors.length + 7} className="p-6 text-center text-muted-foreground">
                  {month
                    ? 'Nenhum lote com data Usi neste mês. Lotes já "ok" ou sem data só aparecem em "Todos os meses".'
                    : 'Nenhuma linha encontrada.'}
                </td>
              </tr>
            )}
            {rows.map(({ schedule, item, first, span }) => (
              <tr key={schedule.id} className={ROW_TONE[item.status] ?? 'hover:bg-muted/40'}>
                <td className={cn(CELL, 'text-center text-muted-foreground tabular-nums')}>
                  {schedule.source_line}
                </td>
                <td className={cn(CELL, 'max-w-80 truncate')} title={schedule.product}>
                  {schedule.product}
                </td>
                {first && (
                  <td
                    rowSpan={span}
                    className={cn(CELL, 'font-semibold whitespace-nowrap tabular-nums')}
                  >
                    {item.lot}
                  </td>
                )}
                <td className={cn(CELL, 'text-right tabular-nums')}>
                  {schedule.quantity === null ? '' : formatNumber(schedule.quantity, 0)}
                </td>
                {sectors.map((sector) => (
                  <SectorCell
                    key={sector}
                    target={schedule.sectors[sector]}
                    tone={
                      sector === 'usinagem' && item.status === 'divergent'
                        ? DIVERGENT_USI
                        : undefined
                    }
                  />
                ))}
                {first && (
                  <>
                    <td
                      rowSpan={span}
                      className={cn(CELL, 'border-l-2 border-l-primary/40 whitespace-nowrap')}
                    >
                      {item.finish ? (
                        <div className="flex flex-col">
                          <span className="font-medium tabular-nums">{shortDate(item.finish)}</span>
                          {item.machines.length > 0 && (
                            <span className="text-muted-foreground">
                              {item.machines.join(', ')}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td rowSpan={span} className={cn(CELL, 'min-w-56')}>
                      <div className="flex flex-col items-start gap-1">
                        <LotStatusBadge status={item.status} />
                        <span className="text-muted-foreground">{statusDetail(item)}</span>
                      </div>
                    </td>
                    <td rowSpan={span} className={cn(CELL, 'text-center')}>
                      <LotConfirmButtons item={item} size="icon-sm" />
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Valores como estão na planilha importada.</span>
        <span>
          <strong className="text-emerald-700 dark:text-emerald-400">Verde</strong> = lote ok
          (planilha "ok", todas as OPs produzidas ou joinha do PCP);{' '}
          <strong className="text-red-700 dark:text-red-400">vermelho</strong> = atrasado; sem cor =
          em dia. Usi amarelo = planilha "ok" com saldo.
        </span>
      </p>
    </div>
  )
}
