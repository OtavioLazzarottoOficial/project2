import { formatCalendarDate, formatNumber } from '@repo/shared/format'
import {
  CalendarCheckIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleHelpIcon,
  ClockAlertIcon,
  CogIcon,
  type LucideIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import { SECTOR_LABELS, SECTORS, type SectorTarget } from '../lot-schedules-api'
import { inPeriod, listMonths, monthLabel, weeksOfMonth } from '../lot-period'

const ALL = 'todos'

function currentMonth() {
  const now = new Date()

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

interface StatusMeta {
  label: string
  icon: LucideIcon
  /** Cor do selo e da borda do card. */
  tone: string
  card: string
}

const STATUS: Record<LotStatus, StatusMeta> = {
  late: {
    label: 'Atrasa na usinagem',
    icon: ClockAlertIcon,
    tone: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400',
    card: 'border-l-4 border-l-red-500 bg-red-50 ring-red-300 hover:bg-red-100/70 dark:bg-red-950/30 dark:ring-red-900 dark:hover:bg-red-950/50',
  },
  overdue: {
    label: 'OPs com entrega vencida',
    icon: TriangleAlertIcon,
    tone: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400',
    card: 'border-l-4 border-l-red-500 bg-red-50 ring-red-300 hover:bg-red-100/70 dark:bg-red-950/30 dark:ring-red-900 dark:hover:bg-red-950/50',
  },
  divergent: {
    label: 'Planilha "ok", mas há saldo',
    icon: CircleHelpIcon,
    tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400',
    card: 'border-l-4 border-l-amber-500 bg-amber-50 ring-amber-300 hover:bg-amber-100/70 dark:bg-amber-950/30 dark:ring-amber-900 dark:hover:bg-amber-950/50',
  },
  on_time: {
    label: 'No prazo',
    icon: CalendarCheckIcon,
    tone: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-400',
    card: 'border-l-4 border-l-sky-500 bg-sky-50 ring-sky-300 hover:bg-sky-100/70 dark:bg-sky-950/30 dark:ring-sky-900 dark:hover:bg-sky-950/50',
  },
  done: {
    label: 'Usinagem concluída',
    icon: CheckCircle2Icon,
    tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400',
    card: 'border-l-4 border-l-emerald-500 bg-emerald-50 ring-emerald-300 hover:bg-emerald-100/70 dark:bg-emerald-950/30 dark:ring-emerald-900 dark:hover:bg-emerald-950/50',
  },
  no_orders: {
    label: 'Sem OPs no sequenciamento',
    icon: CircleDashedIcon,
    tone: 'bg-muted text-muted-foreground',
    card: 'hover:bg-muted/50',
  },
  no_date: {
    label: 'Sem data Usi na planilha',
    icon: CircleDashedIcon,
    tone: 'bg-muted text-muted-foreground',
    card: 'hover:bg-muted/50',
  },
}

const STATUS_ORDER: LotStatus[] = [
  'late',
  'overdue',
  'divergent',
  'on_time',
  'no_orders',
  'no_date',
  'done',
]

const shortDate = (date: string) => formatCalendarDate(date).slice(0, 5)
const daysLabel = (days: number) => (days === 1 ? '1 dia' : `${days} dias`)

function statusDetail(item: LotConference) {
  switch (item.status) {
    case 'late':
      return `Termina ${daysLabel(item.days)} depois do prazo`
    case 'on_time':
      return item.days > 0 ? `Folga de ${daysLabel(item.days)}` : 'Termina no dia do prazo'
    case 'overdue':
      return 'OPs do lote estão nos atrasados do sequenciamento'
    case 'divergent':
      return `${item.orders.length} OP(s) ainda com saldo`
    case 'no_orders':
      return 'Nenhuma OP pendente deste lote nas máquinas'
    case 'no_date':
      return item.raw_targets.some(Boolean)
        ? `Usi na planilha: "${item.raw_targets.filter(Boolean).join('", "')}"`
        : 'Coluna Usi em branco'
    default:
      return 'A planilha marca "ok" e não há saldo'
  }
}

function StatusBadge({ status }: { status: LotStatus }) {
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
  const [status, setStatus] = useState<LotStatus | null>(null)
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
  const visible = inScope.filter((item) => !status || item.status === status)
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
      {lines.length > 1 && (
        <fieldset className="inline-flex w-fit flex-wrap rounded-lg border bg-muted p-0.5">
          <legend className="sr-only">Linha de produção</legend>
          {[null, ...lines].map((value) => (
            <Button
              key={value ?? 'todas'}
              size="sm"
              variant={line === value ? 'default' : 'ghost'}
              aria-pressed={line === value}
              onClick={() => setLine(value)}
            >
              {value ?? 'Todas as linhas'}
            </Button>
          ))}
        </fieldset>
      )}

      <div className="flex flex-wrap items-end gap-3">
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

      <div className="flex flex-wrap gap-2" aria-label="Filtrar por situação">
        <Button
          size="sm"
          variant={status === null ? 'default' : 'outline'}
          aria-pressed={status === null}
          onClick={() => setStatus(null)}
        >
          Todos ({inScope.length})
        </Button>
        {STATUS_ORDER.filter((value) => counts.get(value)).map((value) => (
          <Button
            key={value}
            size="sm"
            variant={status === value ? 'default' : 'outline'}
            aria-pressed={status === value}
            onClick={() => setStatus(status === value ? null : value)}
          >
            {STATUS[value].label} ({counts.get(value)})
          </Button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {month
            ? 'Nenhum lote com data Usi neste período e situação. Lotes já concluídos ("ok") ou sem data só aparecem em "Todos os meses".'
            : 'Nenhum lote nesta situação.'}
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
                <Card className={cn('h-full transition-colors', STATUS[item.status].card)}>
                  <CardHeader>
                    <CardDescription className="flex items-center justify-between gap-2">
                      <span className="truncate">{item.line}</span>
                      <StatusBadge status={item.status} />
                    </CardDescription>
                    <CardTitle className="text-2xl tabular-nums">Lote {item.lot}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3 text-sm">
                    <p
                      className="line-clamp-2 text-xs text-muted-foreground"
                      title={item.products.join('\n')}
                    >
                      {item.products[0]}
                      {item.products.length > 1 && ` + ${item.products.length - 1}`}
                    </p>
                    <dl className="grid grid-cols-2 gap-2 tabular-nums">
                      <div className="rounded-md border bg-card p-2">
                        <dt className="text-xs text-muted-foreground">Usi (planilha)</dt>
                        <dd className="font-semibold">
                          {item.target_done ? 'ok' : item.deadline ? shortDate(item.deadline) : '—'}
                        </dd>
                      </div>
                      <div
                        className={cn(
                          'rounded-md border bg-card p-2',
                          item.status === 'late' &&
                            'border-red-400 bg-red-100 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300',
                        )}
                      >
                        <dt className="text-xs text-muted-foreground">Sequenciamento</dt>
                        <dd className="font-semibold">
                          {item.orders.length === 0
                            ? '—'
                            : item.status === 'overdue'
                              ? 'Atrasado'
                              : item.finish
                                ? shortDate(item.finish)
                                : '—'}
                        </dd>
                      </div>
                    </dl>
                    <p
                      className={cn(
                        'text-xs font-medium',
                        item.status === 'late' || item.status === 'overdue'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-muted-foreground',
                      )}
                    >
                      {statusDetail(item)}
                    </p>
                    {item.orders.length > 0 && (
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CogIcon className="size-3.5" aria-hidden />
                        {item.orders.length} OP(s) em {item.machines.length} máquina(s)
                      </p>
                    )}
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
                              (overdue || afterDeadline) &&
                                'bg-red-50 hover:bg-red-100/70 dark:bg-red-950/30',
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
                                <span
                                  className={cn(
                                    afterDeadline && 'font-semibold text-red-700 dark:text-red-400',
                                  )}
                                >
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
