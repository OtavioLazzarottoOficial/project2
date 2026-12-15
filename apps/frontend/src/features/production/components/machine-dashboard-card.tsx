import { formatCalendarDate, formatDuration, formatNumber } from '@repo/shared/format'
import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, ChevronDownIcon, TriangleAlertIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { percent } from '../percent'
import type { MachineDashboard } from '../production-api'

const qty = (value: number) => value.toLocaleString('pt-BR')

function Progress({ value, label }: { value: number; label: string }) {
  return (
    <progress
      aria-label={label}
      max={100}
      value={value}
      className={cn(
        'h-2 w-full appearance-none overflow-hidden rounded-full bg-muted',
        '[&::-webkit-progress-bar]:bg-muted',
        value >= 100
          ? '[&::-moz-progress-bar]:bg-ok [&::-webkit-progress-value]:bg-ok'
          : '[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary',
      )}
    />
  )
}

function Detail({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('tabular-nums', alert && 'font-medium text-late-fg')}>{value}</dd>
    </div>
  )
}

/**
 * Andamento de uma máquina no painel: semana, três números (carga, término
 * da fila, apontado hoje) e a próxima OP. O resto fica em "Mais detalhes".
 */
export function MachineDashboardCard({ data }: { data: MachineDashboard }) {
  const { machine, pending, week, next_order: next } = data
  const weekPercent = percent(week.produced_qty, week.required_qty)
  const late = pending.late_orders > 0
  const finishLate = data.plan.late_orders > 0

  return (
    <Card className={cn(late && 'border-l-4 border-l-late')}>
      <CardHeader>
        <CardTitle>{machine.name}</CardTitle>
        <CardDescription>
          {pending.orders > 0 ? `${qty(pending.orders)} OPs na fila` : 'Sem OPs pendentes'}
        </CardDescription>
        <CardAction>
          {late ? (
            <Badge className="bg-late-soft text-late-fg">
              <TriangleAlertIcon aria-hidden />
              {qty(pending.late_orders)} atrasada(s)
            </Badge>
          ) : (
            <Badge className="bg-ok-soft text-ok-fg">Em dia</Badge>
          )}
        </CardAction>
      </CardHeader>

      <CardContent className="grid gap-4">
        <section className="grid gap-1.5" aria-label="Semana">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-muted-foreground">
              Semana {formatCalendarDate(week.from).slice(0, 5)} a{' '}
              {formatCalendarDate(week.to).slice(0, 5)}
            </span>
            <span className="font-semibold tabular-nums">{weekPercent}%</span>
          </div>
          <Progress value={weekPercent} label={`Peças produzidas na semana: ${weekPercent}%`} />
          <p className="text-xs text-muted-foreground tabular-nums">
            {qty(week.produced_qty)} de {qty(week.required_qty)} peças
          </p>
        </section>

        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-muted/60 px-2 py-2">
            <dt className="text-xs text-muted-foreground">Carga</dt>
            <dd className="font-semibold tabular-nums">{formatNumber(data.plan.workdays, 1)} d</dd>
          </div>
          <div
            className={cn('rounded-lg bg-muted/60 px-2 py-2', finishLate && 'bg-late-soft')}
            title={
              finishLate
                ? `${qty(data.plan.late_orders)} OP(s) previstas para terminar depois da entrega`
                : 'Todas as OPs previstas até a data de entrega'
            }
          >
            <dt className="text-xs text-muted-foreground">Termina</dt>
            <dd className={cn('font-semibold tabular-nums', finishLate && 'text-late-fg')}>
              {data.plan.finish_date ? formatCalendarDate(data.plan.finish_date).slice(0, 5) : '—'}
            </dd>
          </div>
          <div className="rounded-lg bg-muted/60 px-2 py-2">
            <dt className="text-xs text-muted-foreground">Hoje</dt>
            <dd className="font-semibold tabular-nums">{qty(data.produced_today)} pç</dd>
          </div>
        </dl>

        <div className="text-sm">
          <p className="text-xs text-muted-foreground">Próxima OP</p>
          {next ? (
            <p className="truncate" title={`${next.number} — ${next.component}`}>
              <span className="font-mono text-xs">{next.number}</span>{' '}
              <span className={cn(next.late && 'text-late-fg')}>{next.component}</span>
            </p>
          ) : (
            <p className="text-muted-foreground">Fila vazia</p>
          )}
        </div>

        <details className="group text-xs">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-foreground">
            Mais detalhes
            <ChevronDownIcon
              className="size-3.5 transition-transform group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <dl className="mt-2 grid gap-1">
            <Detail
              label="m² da semana"
              value={`${formatNumber(week.produced_area_m2)} / ${formatNumber(week.area_m2)}`}
            />
            <Detail
              label="OPs concluídas na semana"
              value={`${qty(week.completed_orders)} / ${qty(week.orders)}`}
            />
            <Detail label="Peças a produzir" value={qty(pending.balance_qty)} />
            <Detail label="m² a produzir" value={formatNumber(pending.area_m2)} />
            <Detail
              label="Tempo previsto"
              value={formatDuration(pending.production_seconds + pending.setup_seconds)}
            />
            <Detail
              label="Saldo atrasado"
              value={`${qty(pending.late_balance_qty)} pç`}
              alert={pending.late_balance_qty > 0}
            />
            <Detail
              label="Atv. anterior"
              value={`${qty(pending.released)} liberadas · ${qty(pending.partial)} parciais · ${qty(pending.blocked)} bloqueadas`}
              alert={pending.blocked > 0}
            />
            {next && (
              <Detail
                label="Próxima OP: entrega / saldo"
                value={`${formatCalendarDate(next.due_date)} · ${qty(next.balance_qty)} pç`}
                alert={next.late}
              />
            )}
          </dl>
        </details>
      </CardContent>

      <CardFooter>
        <Button variant="ghost" size="sm" asChild className="ml-auto">
          <Link to="/sequenciamento" search={{ maquina: machine.id }}>
            Ver sequenciamento
            <ArrowRightIcon aria-hidden />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  )
}
