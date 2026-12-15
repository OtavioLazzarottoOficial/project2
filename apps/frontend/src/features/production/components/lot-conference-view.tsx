import { formatCalendarDate, formatNumber } from '@repo/shared/format'
import { useId, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
import { shortDate, STATUS, STATUS_GROUPS, type StatusGroupKey, statusDetail } from '../lot-status'
import { SECTOR_LABELS, SECTORS, type SectorTarget } from '../lot-schedules-api'
import { inPeriod, listMonths, monthLabel, weeksOfMonth } from '../lot-period'
import { LotConfirmButtons } from './lot-confirm-buttons'
import { LotStatusBadge as StatusBadge } from './lot-status-badge'

const ALL = 'todos'

function currentMonth() {
  const now = new Date()

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function targetLabel(target: SectorTarget | undefined) {
  if (!target) return '—'
  if (target.status === 'DONE') return 'ok'
  if (target.status === 'DATE' && target.date) return shortDate(target.date)

  return target.raw || '—'
}

/** Cards de lote com a conferência da usinagem e o modal com as OPs do lote. */
export function LotConferenceView({ items }: { items: LotConference[] }) {
  const lines = [...new Set(items.map((item) => item.line))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  )
  const [line, setLine] = useState<string | null>(null)
  const monthId = useId()
  const weekId = useId()
  const lineId = useId()
  const [group, setGroup] = useState<StatusGroupKey | null>(null)
  // Começa no mês atual quando há lotes com Usi nele; senão, mostra todos.
  const [month, setMonth] = useState<string | null>(() =>
    items.some((item) => item.deadline?.startsWith(currentMonth())) ? currentMonth() : null,
  )
  const [weekStart, setWeekStart] = useState<string | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const inLine = items.filter((item) => !line || item.line === line)
  const months = listMonths(inLine.map((item) => item.deadline))
  const weeks = month ? weeksOfMonth(month) : []
  const week = weeks.find((item) => item.start === weekStart) ?? null
  const inScope = inLine.filter((item) => inPeriod(item.deadline, month, week))
  const groupStatuses = STATUS_GROUPS.find((item) => item.key === group)?.statuses as
    readonly LotStatus[] | undefined
  const visible = inScope.filter((item) => !groupStatuses || groupStatuses.includes(item.status))
  const open = items.find((item) => item.key === openKey)
  const counts = new Map<LotStatus, number>()
  const weekCount = (start: string, end: string) =>
    inLine.filter((item) => item.deadline && item.deadline >= start && item.deadline <= end).length

  for (const item of inScope) counts.set(item.status, (counts.get(item.status) ?? 0) + 1)
  if (month && !months.some((item) => item.month === month)) {
    months.push({ month, count: 0 })
    months.sort((a, b) => a.month.localeCompare(b.month))
  }

  return (
    <div className="flex flex-col gap-4">
      <dl
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        aria-label="Resumo por situação"
      >
        {STATUS_GROUPS.map((item) => {
          const count = item.statuses.reduce(
            (total, value) => total + (counts.get(value as LotStatus) ?? 0),
            0,
          )
          const active = group === item.key

          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => setGroup(active ? null : item.key)}
              className={cn(
                'rounded-xl border bg-card px-4 py-3 text-left transition-colors outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring',
                active && 'ring-2 ring-primary',
                item.tone === 'late' && count > 0 && 'border-late-border bg-late-soft',
              )}
            >
              <dt className="text-xs text-muted-foreground">{item.label}</dt>
              <dd
                className={cn(
                  'text-2xl font-semibold tabular-nums',
                  count > 0 && item.tone === 'late' && 'text-late-fg',
                  count > 0 && item.tone === 'warn' && 'text-warn-fg',
                  count > 0 && item.tone === 'ok' && 'text-ok-fg',
                )}
              >
                {count}
              </dd>
            </button>
          )
        })}
      </dl>

      <div className="flex flex-wrap items-end gap-3">
        {lines.length > 1 && (
          <div className="grid gap-1.5">
            <Label htmlFor={lineId}>Linha</Label>
            <Select
              value={line ?? ALL}
              onValueChange={(value) => setLine(value === ALL ? null : value)}
            >
              <SelectTrigger id={lineId} className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas as linhas</SelectItem>
                {lines.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor={monthId}>Mês (data Usi)</Label>
          <Select
            value={month ?? ALL}
            onValueChange={(value) => {
              setMonth(value === ALL ? null : value)
              setWeekStart(null)
            }}
          >
            <SelectTrigger id={monthId} className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos os meses</SelectItem>
              {months
                .slice()
                .reverse()
                .map((item) => (
                  <SelectItem key={item.month} value={item.month}>
                    {monthLabel(item.month)} ({item.count})
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={weekId}>Semana</Label>
          <Select
            value={week?.start ?? ALL}
            disabled={!month}
            onValueChange={(value) => setWeekStart(value === ALL ? null : value)}
          >
            <SelectTrigger id={weekId} className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{month ? 'Todas as semanas' : 'Escolha um mês'}</SelectItem>
              {weeks.map((item) => (
                <SelectItem key={item.start} value={item.start}>
                  {`Semana ${item.index} · ${shortDate(item.start)} a ${shortDate(item.end)} (${weekCount(item.start, item.end)})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {month
            ? 'Nenhum lote com data Usi neste período e situação. Lotes já concluídos ("ok") ou sem data só aparecem em "Todos os meses".'
            : 'Nenhum lote nesta situação.'}
          {group && (
            <>
              {' '}
              <button
                type="button"
                className="font-medium text-primary underline"
                onClick={() => setGroup(null)}
              >
                Mostrar todos
              </button>
            </>
          )}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                onClick={() => setOpenKey(item.key)}
                aria-label={`Ver lote ${item.lot} (${item.line})`}
                className="block h-full w-full rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card
                  size="sm"
                  className={cn(
                    'h-full transition-colors hover:bg-accent/50',
                    STATUS[item.status].card,
                  )}
                >
                  <CardHeader>
                    <CardDescription className="flex items-center justify-between gap-2">
                      <span className="truncate">{item.line}</span>
                      <StatusBadge status={item.status} />
                    </CardDescription>
                    <CardTitle className="text-xl tabular-nums">Lote {item.lot}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-1.5 text-xs">
                    <p className="truncate text-muted-foreground" title={item.products.join('\n')}>
                      {item.products[0]}
                      {item.products.length > 1 && ` + ${item.products.length - 1}`}
                    </p>
                    <p className="tabular-nums">
                      <span className="text-muted-foreground">Usi </span>
                      <span className="font-medium">
                        {item.target_done ? 'ok' : item.deadline ? shortDate(item.deadline) : '—'}
                      </span>
                      <span className="text-muted-foreground"> · Seq. </span>
                      <span
                        className={cn(
                          'font-medium',
                          (item.status === 'late' || item.status === 'overdue') && 'text-late-fg',
                        )}
                      >
                        {item.orders.length === 0
                          ? '—'
                          : item.status === 'overdue'
                            ? 'atrasado'
                            : item.finish
                              ? shortDate(item.finish)
                              : '—'}
                      </span>
                    </p>
                    <p
                      className={cn(
                        item.status === 'late' || item.status === 'overdue'
                          ? 'font-medium text-late-fg'
                          : 'text-muted-foreground',
                      )}
                    >
                      {statusDetail(item)}
                    </p>
                  </CardContent>
                </Card>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={Boolean(open)} onOpenChange={(value) => !value && setOpenKey(null)}>
        {open && (
          <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-[min(72rem,calc(100%-2rem))]">
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                Lote {open.lot}
                <StatusBadge status={open.status} />
              </DialogTitle>
              <DialogDescription>
                {open.line} · {statusDetail(open)}
              </DialogDescription>
              <div className="pt-1">
                <LotConfirmButtons item={open} />
              </div>
            </DialogHeader>

            <div className="min-h-0 overflow-y-auto">
              <div className="mb-4 overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto (planilha)</TableHead>
                      <TableHead className="text-right">Qtd</TableHead>
                      {SECTORS.map((sector) => (
                        <TableHead
                          key={sector}
                          className={cn('text-center', sector === 'usinagem' && 'bg-muted')}
                        >
                          {SECTOR_LABELS[sector]}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {open.rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="max-w-72 truncate" title={row.product}>
                          {row.product}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.quantity === null ? '—' : formatNumber(row.quantity, 0)}
                        </TableCell>
                        {SECTORS.map((sector) => (
                          <TableCell
                            key={sector}
                            className={cn(
                              'text-center tabular-nums',
                              sector === 'usinagem' && 'bg-muted font-semibold',
                            )}
                          >
                            {targetLabel(row.sectors[sector])}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {open.orders.length === 0 ? (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Nenhuma OP pendente deste lote nas máquinas do sequenciamento.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Máquina</TableHead>
                        <TableHead>OP</TableHead>
                        <TableHead>Componente</TableHead>
                        <TableHead className="text-right">Saldo</TableHead>
                        <TableHead>Entrega</TableHead>
                        <TableHead>Término previsto</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {open.orders.map(({ order, machine, finish, overdue }) => {
                        const afterDeadline =
                          !overdue && finish && open.deadline && finish > open.deadline

                        return (
                          <TableRow
                            key={order.id}
                            className={cn(
                              (overdue || afterDeadline) && 'bg-late-soft hover:bg-late-soft/60',
                            )}
                          >
                            <TableCell className="whitespace-nowrap">{machine.name}</TableCell>
                            <TableCell className="font-mono text-xs">{order.number}</TableCell>
                            <TableCell className="max-w-64 truncate" title={order.component}>
                              {order.component}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(order.balance_qty, 0)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap tabular-nums">
                              {formatCalendarDate(order.due_date)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap tabular-nums">
                              {overdue ? (
                                <Badge variant="destructive">Entrega vencida</Badge>
                              ) : finish ? (
                                <span className={cn(afterDeadline && 'font-semibold text-late-fg')}>
                                  {formatCalendarDate(finish)}
                                </span>
                              ) : (
                                '—'
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
