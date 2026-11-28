import { formatCalendarDate, formatDuration, formatNumber } from '@repo/shared/format'
import { Link } from '@tanstack/react-router'
import { AlertTriangleIcon, ArrowRightIcon, CheckCircle2Icon } from 'lucide-react'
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
          ? '[&::-moz-progress-bar]:bg-emerald-600 [&::-webkit-progress-value]:bg-emerald-600'
          : '[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary',
      )}
    />
  )
}

function Stat({
  label,
  value,
  hint,
  alert,
}: {
  label: string
  value: string
  hint?: string
  alert?: boolean
}) {
  return (
    <div className="rounded-md border bg-background p-2" title={hint}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'text-base font-semibold tabular-nums',
          alert && 'text-red-600 dark:text-red-400',
        )}
      >
        {value}
      </dd>
    </div>
  )
}

/** Andamento de uma máquina no painel do PCP. */
export function MachineDashboardCard({ data }: { data: MachineDashboard }) {
  const { machine, pending, week, next_order: next } = data
  const weekPercent = percent(week.produced_qty, week.required_qty)
  const areaPercent = percent(week.produced_area_m2, week.area_m2)
  const late = pending.late_orders > 0

  return (
    <Card className={cn(late && 'border-red-300 dark:border-red-900')}>
      <CardHeader>
        <CardTitle>{machine.name}</CardTitle>
        <CardDescription>
          {pending.orders > 0 ? `${qty(pending.orders)} OP(s) na fila` : 'Sem OPs pendentes'}
        </CardDescription>
        <CardAction>
          {late ? (
            <Badge variant="destructive">
              <AlertTriangleIcon aria-hidden />
              {qty(pending.late_orders)} atrasada(s)
            </Badge>
          ) : (
            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              <CheckCircle2Icon aria-hidden />
              Em dia
            </Badge>
          )}
        </CardAction>
      </CardHeader>

      <CardContent className="grid gap-4">
        <section className="grid gap-2" aria-label="Semana">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="font-medium">
              Semana {formatCalendarDate(week.from).slice(0, 5)} a{' '}
              {formatCalendarDate(week.to).slice(0, 5)}
            </span>
            <span className="tabular-nums text-muted-foreground">{weekPercent}%</span>
          </div>
          <Progress value={weekPercent} label={`Peças produzidas na semana: ${weekPercent}%`} />
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Peças</dt>
              <dd className="tabular-nums">
                {qty(week.produced_qty)} / {qty(week.required_qty)}
              </dd>
            </div>
            <div className="flex justify-between gap-2" title={`${areaPercent}% do m² da semana`}>
              <dt className="text-muted-foreground">m²</dt>
              <dd className="tabular-nums">
                {formatNumber(week.produced_area_m2)} / {formatNumber(week.area_m2)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">OPs concluídas</dt>
              <dd className="tabular-nums">
                {qty(week.completed_orders)} / {qty(week.orders)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Apontado hoje</dt>
              <dd className="font-medium tabular-nums">{qty(data.produced_today)} pç</dd>
            </div>
          </dl>
        </section>

        <dl className="grid grid-cols-2 gap-2">
          <Stat label="Peças a produzir" value={qty(pending.balance_qty)} />
          <Stat
            label="m² a produzir"
            value={formatNumber(pending.area_m2)}
            hint="m² proporcional ao saldo das OPs da fila"
          />
          <Stat
            label="Tempo previsto"
            value={formatDuration(pending.production_seconds + pending.setup_seconds)}
            hint={`Produção ${formatDuration(pending.production_seconds)} + setup ${formatDuration(pending.setup_seconds)}`}
          />
          <Stat
            label="Saldo atrasado"
            value={`${qty(pending.late_balance_qty)} pç`}
            alert={pending.late_balance_qty > 0}
          />
          <Stat
            label="Carga da fila"
            value={`${formatNumber(data.plan.workdays, 1)} dia(s)`}
            hint="Dias úteis de trabalho pela capacidade diária (horas × produtividade)"
          />
          <Stat
            label="Fila termina em"
            value={data.plan.finish_date ? formatCalendarDate(data.plan.finish_date) : '—'}
            hint={
              data.plan.late_orders > 0
                ? `${qty(data.plan.late_orders)} OP(s) previstas para terminar depois da entrega`
                : 'Todas as OPs previstas até a data de entrega'
            }
            alert={data.plan.late_orders > 0}
          />
        </dl>

        {data.plan.late_orders > 0 && (
          <p className="text-xs text-red-600 dark:text-red-400">
            {qty(data.plan.late_orders)} OP(s) previstas para terminar depois da data de entrega no
            plano diário.
          </p>
        )}

        <div className="flex flex-wrap gap-1.5 text-xs" aria-label="Atividade anterior">
          <span className="text-muted-foreground">Atv. anterior:</span>
          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            {qty(pending.released)} liberada(s)
          </Badge>
          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            {qty(pending.partial)} parcial(is)
          </Badge>
          <Badge className="bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">
            {qty(pending.blocked)} bloqueada(s)
          </Badge>
        </div>

        <div className="rounded-md border border-dashed p-2 text-sm">
          <p className="text-xs text-muted-foreground">Próxima OP</p>
          {next ? (
            <>
              <p className="font-medium">
                <span className="font-mono text-xs">{next.number}</span> — {next.component}
              </p>
              <p
                className={cn(
                  'text-xs',
                  next.late ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground',
                )}
              >
                Entrega {formatCalendarDate(next.due_date)}
                {next.late && ' (atrasada)'} · saldo {qty(next.balance_qty)} pç
              </p>
            </>
          ) : (
            <p className="text-muted-foreground">Fila vazia</p>
          )}
        </div>
      </CardContent>

      <CardFooter>
        <Button variant="outline" size="sm" asChild className="ml-auto">
          <Link to="/sequenciamento" search={{ maquina: machine.id }}>
            Ver fila
            <ArrowRightIcon aria-hidden />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  )
}
