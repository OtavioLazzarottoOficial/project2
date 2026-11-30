import { formatCalendarDate, formatDuration, formatNumber } from '@repo/shared/format'
import {
  CalendarCheckIcon,
  CalendarDaysIcon,
  ClockAlertIcon,
  HourglassIcon,
  InboxIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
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
import { cn } from '@/lib/utils'
import {
  applyLateFit,
  buildDailyPlan,
  buildLateDays,
  isInDailyPlan,
  appendEmptyWeeks,
  fillLastWeek,
  fitLateDays,
  freeSeconds,
  type LateDayView,
  type LateFit,
  type PlanDayView,
  type PlanMode,
} from '../daily-plan'
import { percent } from '../percent'
import { hours, weekdayName } from '../plan-format'
import type { FactoryCapacity, QueueOrder } from '../production-api'
import { getDraggedOrders, isOrdersDrag, setDraggedOrders } from '../drag-orders'
import { usePlanOrderDays } from '../production-queries'
import { DaySequenceButton } from './day-sequence-dialog'
import { MoveDayButton } from './move-day-dialog'
import { DailyPlanDayTable } from './daily-plan-table'

interface DailyPlanCardsProps {
  orders: QueueOrder[]
  /** Hoje na fábrica: o plano começa aqui (ou no próximo dia útil). */
  referenceDate: string
  capacity: FactoryCapacity
  /** Distribuição da fila: pela entrega (padrão, como o PDF) ou dia cheio. */
  mode?: PlanMode
  machineName?: string
  onRegister: (order: QueueOrder) => void
}

type Selection = { kind: 'late' | 'plan'; date: string }

function daysLabel(days: number) {
  return days === 1 ? '1 dia' : `${days} dias`
}

/**
 * Plano diário em cards: primeiro os dias com OPs atrasadas (pela data de
 * entrega original, sem empurrar para os dias seguintes), depois um card por
 * dia útil do plano. Ao clicar, abre um modal com o sequenciamento daquele dia.
 */
export function DailyPlanCards({
  orders,
  referenceDate,
  capacity,
  mode = 'entrega',
  machineName,
  onRegister,
}: DailyPlanCardsProps) {
  const [selected, setSelected] = useState<Selection | null>(null)
  const [fitLate, setFitLate] = useState(false)
  const lateDays = buildLateDays(orders, referenceDate)
  // Semana seguinte vazia: lugar para soltar OPs ao reorganizar.
  const baseWeeks = appendEmptyWeeks(
    fillLastWeek(
      buildDailyPlan(orders.filter(isInDailyPlan), {
        start_date: referenceDate,
        capacity_seconds: capacity.daily_seconds,
        mode,
      }),
      capacity.daily_seconds,
    ),
    capacity.daily_seconds,
  )
  const basePlanDays = baseWeeks.flatMap((week) => week.days)
  const fit = fitLate && lateDays.length > 0 ? fitLateDays(lateDays, basePlanDays) : null
  const weeks = fit ? applyLateFit(baseWeeks, fit) : baseWeeks
  const planDays = weeks.flatMap((week) => week.days)
  const lateDay =
    selected?.kind === 'late' ? lateDays.find((day) => day.date === selected.date) : undefined
  const planDay =
    selected?.kind === 'plan' ? planDays.find((day) => day.date === selected.date) : undefined
  const openDay = lateDay ?? planDay
  const lateOrders = lateDays.reduce((total, day) => total + day.rows.length, 0)
  const lateSeconds = lateDays.reduce((total, day) => total + day.totals.used_seconds, 0)
  const freeTotal = basePlanDays.reduce((total, day) => total + freeSeconds(day.totals), 0)
  const planDays_ = usePlanOrderDays()
  const [dropDate, setDropDate] = useState<string | null>(null)
  // Dia de onde saiu o card arrastado: soltar nele mesmo não muda nada.
  const [dragSource, setDragSource] = useState<string | null>(null)

  /** OPs que começam no dia (as que continuam de outro dia ficam onde estão). */
  const dayOrderIds = (day: PlanDayView) => [
    ...new Set(day.rows.filter((row) => row.starts).map((row) => row.order.id)),
  ]

  /** OPs soltas num dia: começam exatamente nele. */
  function dropOn(date: string, ids: string[]) {
    if (ids.length === 0) return

    planDays_.mutate(
      ids.map((id) => ({ order_id: id, planned_date: date })),
      {
        onSuccess: () =>
          toast.success(
            `${ids.length} OP(s) em ${weekdayName(date)}, ${formatCalendarDate(date).slice(0, 5)}.`,
          ),
      },
    )
  }

  /** Tira todos os atrasados dos dias e guarda no card Para reorganizar. */
  function holdAllLate() {
    const ids = lateDays.flatMap((day) => day.rows.map((row) => row.order.id))

    planDays_.mutate(
      ids.map((id) => ({ order_id: id, planned_date: null, on_hold: true })),
      {
        onSuccess: () => toast.success(`${ids.length} OP(s) atrasada(s) no card Para reorganizar.`),
      },
    )
  }

  /** Grava o encaixe sugerido: cada atrasada começa no primeiro dia do encaixe. */
  function applyFit() {
    if (!fit) return

    const items = [...fit.placements_by_order].flatMap(([orderId, placements]) =>
      placements[0] ? [{ order_id: orderId, planned_date: placements[0].date }] : [],
    )

    planDays_.mutate(items, {
      onSuccess: () => {
        toast.success(`${items.length} OP(s) atrasada(s) fixada(s) nos dias do encaixe.`)
        setFitLate(false)
      },
    })
  }

  return (
    <div className="flex flex-col gap-6">
      {lateDays.length > 0 && (
        <section
          aria-label="Sequenciamento atrasado"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/60 p-4 dark:border-red-900/60 dark:bg-red-950/20"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-400">
              <TriangleAlertIcon className="size-4" aria-hidden />
              Atrasados
            </h2>
            <span className="text-xs text-red-700/80 tabular-nums dark:text-red-400/80">
              {lateOrders} OP(s) pendente(s) de {lateDays.length} dia(s) · {hours(lateSeconds)} de
              produção pendente · {hours(freeTotal)} livres no plano
              {freeTotal >= lateSeconds
                ? ' (cabem)'
                : ` (faltam ${hours(lateSeconds - freeTotal)})`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant={fitLate ? 'default' : 'outline'}
              aria-pressed={fitLate}
              onClick={() => setFitLate(!fitLate)}
            >
              <CalendarCheckIcon aria-hidden />
              {fitLate ? 'Encaixe nas horas livres ativo' : 'Encaixar atrasados nas horas livres'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={planDays_.isPending}
              onClick={holdAllLate}
              title="Tira todos os atrasados daqui e guarda no card Para reorganizar, para você distribuir nos dias"
            >
              <InboxIcon aria-hidden />
              Mandar todos para reorganizar
            </Button>
            {fit && fit.placements_by_order.size > 0 && (
              <Button
                size="sm"
                disabled={planDays_.isPending}
                onClick={applyFit}
                title="Grava o encaixe: cada OP atrasada fica com o dia em que o encaixe a começa. Dá para ajustar depois com Mover para outro dia."
              >
                <CalendarCheckIcon aria-hidden />
                {planDays_.isPending ? 'Fixando…' : 'Fixar encaixe nos dias'}
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              {fit
                ? `Sugestão: ${hours(lateSeconds - fit.unfitted_seconds)} encaixadas nas horas livres${fit.unfitted_seconds > 0 ? ` · ${hours(fit.unfitted_seconds)} sem espaço` : ''}. As OPs em dia não mudam e os atrasos continuam aqui até o apontamento.`
                : 'Simula o encaixe só nas horas que sobram de cada dia, sem empurrar as OPs em dia.'}
            </p>
          </div>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {lateDays.map((day) => (
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrastar é atalho; o mesmo se faz pelo seletor de dia
              <li
                key={day.date}
                draggable
                onDragStart={(event) =>
                  setDraggedOrders(
                    event,
                    day.rows.map((row) => row.order.id),
                  )
                }
                title="Arraste para um dia da semana ou para o card Para reorganizar"
              >
                <LateDayCard
                  day={day}
                  fit={fit}
                  onOpen={() => setSelected({ kind: 'late', date: day.date })}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {weeks.map((week) => (
        <section key={week.start} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">
              Semana {formatCalendarDate(week.start).slice(0, 5)} a{' '}
              {formatCalendarDate(week.end).slice(0, 5)}
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatNumber(week.totals.area_m2)} m² · {hours(week.totals.used_seconds)} de{' '}
              {hours(week.totals.capacity_seconds)} ·{' '}
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                {hours(Math.max(0, week.totals.capacity_seconds - week.totals.used_seconds))} livres
              </span>
            </span>
          </div>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {week.days.map((day) => (
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrastar é atalho; o mesmo se faz pelo seletor de dia
              <li
                key={day.date}
                draggable={dayOrderIds(day).length > 0}
                onDragStart={(event) => {
                  setDragSource(day.date)
                  setDraggedOrders(event, dayOrderIds(day))
                }}
                onDragEnd={() => setDragSource(null)}
                title="Arraste para outro dia (as OPs dele começam lá) ou para Para reorganizar"
                onDragOver={(event) => {
                  if (!isOrdersDrag(event) || day.date < referenceDate || dragSource === day.date)
                    return
                  event.preventDefault()
                  setDropDate(day.date)
                }}
                onDragLeave={() =>
                  setDropDate((current) => (current === day.date ? null : current))
                }
                onDrop={(event) => {
                  event.preventDefault()
                  setDropDate(null)
                  dropOn(day.date, getDraggedOrders(event))
                }}
                className={cn(
                  'rounded-xl transition-shadow',
                  dropDate === day.date && 'ring-4 ring-violet-500',
                )}
              >
                <DayCard
                  day={day}
                  isToday={day.date === referenceDate}
                  onOpen={() => setSelected({ kind: 'plan', date: day.date })}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <Dialog open={Boolean(openDay)} onOpenChange={(open) => !open && setSelected(null)}>
        {openDay && (
          <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-[min(90rem,calc(100%-2rem))]">
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {weekdayName(openDay.date)}, {formatCalendarDate(openDay.date)}
                {lateDay && (
                  <Badge variant="destructive">Atrasado há {daysLabel(lateDay.days_late)}</Badge>
                )}
                {planDay?.date === referenceDate && <Badge>Hoje</Badge>}
              </DialogTitle>
              <DialogDescription>
                {machineName ? `${machineName} · ` : ''}
                {lateDay
                  ? `${lateDay.rows.length} OP(s) com entrega neste dia ainda pendente(s) · ${formatNumber(lateDay.totals.quantity, 0)} peças de saldo · ${formatNumber(lateDay.totals.area_m2)} m² · ${hours(lateDay.totals.used_seconds)} de produção pendente`
                  : planDay &&
                    `${planDay.rows.length} OP(s) · ${formatNumber(planDay.totals.area_m2)} m² · ocupação ${hours(planDay.totals.used_seconds)} de ${hours(planDay.totals.capacity_seconds)} (${percent(planDay.totals.used_seconds, planDay.totals.capacity_seconds)}%) · ${hours(freeSeconds(planDay.totals))} livres`}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap justify-end gap-2">
              <MoveDayButton
                day={openDay}
                referenceDate={referenceDate}
                isLateDay={Boolean(lateDay)}
              />
              <DaySequenceButton
                day={openDay}
                isLateDay={Boolean(lateDay)}
                referenceDate={referenceDate}
                mode={mode}
              />
            </div>
            {lateDay && fit && <PlacementList day={lateDay} fit={fit} />}
            <div className="min-h-0 overflow-y-auto">
              <DailyPlanDayTable
                day={openDay}
                referenceDate={referenceDate}
                mode={mode}
                onRegister={onRegister}
              />
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}

function placedQuantity(fit: LateFit, orderId: string) {
  return (fit.placements_by_order.get(orderId) ?? []).reduce(
    (total, placement) => total + placement.quantity,
    0,
  )
}

/** Encaixe sugerido de cada OP de um dia atrasado (no modal). */
function PlacementList({ day, fit }: { day: LateDayView; fit: LateFit }) {
  return (
    <div className="rounded-lg border bg-muted/40 p-3 text-xs">
      <p className="mb-2 font-medium">Encaixe sugerido nas horas livres</p>
      <ul className="flex flex-col gap-1">
        {day.rows.map((row) => {
          const placements = fit.placements_by_order.get(row.order.id) ?? []
          const missing = row.quantity - placedQuantity(fit, row.order.id)

          return (
            <li key={row.order.id} className="flex flex-wrap gap-x-2 tabular-nums">
              <span className="font-mono">OP {row.order.number}</span>
              <span className="text-muted-foreground">
                {placements.length
                  ? placements
                      .map(
                        (placement) =>
                          `${formatCalendarDate(placement.date).slice(0, 5)} (${formatNumber(placement.quantity, 0)} pç)`,
                      )
                      .join(' · ')
                  : 'sem espaço nas horas livres'}
              </span>
              {placements.length > 0 && missing > 0 && (
                <span className="font-medium text-red-600 dark:text-red-400">
                  faltam {formatNumber(missing, 0)} pç
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function LateDayCard({
  day,
  fit,
  onOpen,
}: {
  day: LateDayView
  fit: LateFit | null
  onOpen: () => void
}) {
  const fullyPlaced = fit
    ? day.rows.filter((row) => placedQuantity(fit, row.order.id) >= row.quantity).length
    : 0
  const placedDates = fit
    ? [
        ...new Set(
          day.rows.flatMap((row) =>
            (fit.placements_by_order.get(row.order.id) ?? []).map((placement) => placement.date),
          ),
        ),
      ].sort()
    : []

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Ver sequenciamento atrasado de ${weekdayName(day.date)}, ${formatCalendarDate(day.date)}`}
      className="block h-full w-full rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="h-full ring-red-300 transition-colors hover:bg-red-50 dark:ring-red-900 dark:hover:bg-red-950/40">
        <CardHeader>
          <CardDescription className="flex items-center gap-1.5">
            <CalendarDaysIcon className="size-3.5" aria-hidden />
            {weekdayName(day.date)}
            <Badge variant="destructive" className="ml-auto">
              Atrasado
            </Badge>
          </CardDescription>
          <CardTitle className="text-2xl tabular-nums text-red-700 dark:text-red-400">
            {formatCalendarDate(day.date)}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <p className="flex items-center gap-1.5 font-medium text-red-700 dark:text-red-400">
            <ClockAlertIcon className="size-4" aria-hidden />
            {daysLabel(day.days_late)} de atraso
          </p>
          <p className="text-xs text-muted-foreground">
            Há sequenciamento pendente deste dia que não foi feito.
          </p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{day.rows.length} OP(s) pendente(s)</span>
            <span className="font-medium tabular-nums">{formatNumber(day.totals.area_m2)} m²</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>Saldo {formatNumber(day.totals.quantity, 0)} pç</span>
            <span>Pendente {formatDuration(day.totals.used_seconds)}</span>
          </div>
          {fit && (
            <p
              className={cn(
                'flex items-center gap-1.5 text-xs font-medium',
                fullyPlaced === day.rows.length
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400',
              )}
            >
              <CalendarCheckIcon className="size-3.5 shrink-0" aria-hidden />
              {placedDates.length
                ? `Encaixe: ${placedDates.map((date) => formatCalendarDate(date).slice(0, 5)).join(', ')} · ${fullyPlaced} de ${day.rows.length} OP(s) completa(s)`
                : 'Sem horas livres para encaixar'}
            </p>
          )}
        </CardContent>
      </Card>
    </button>
  )
}

function DayCard({
  day,
  isToday,
  onOpen,
}: {
  day: PlanDayView
  isToday: boolean
  onOpen: () => void
}) {
  const load = percent(day.totals.used_seconds, day.totals.capacity_seconds)
  // OPs (ou partes) feitas depois da entrega: atrasadas neste dia.
  const afterDue = day.rows.filter((row) => row.order.due_date < day.date)
  const lateCount = new Set(afterDue.map((row) => row.order.id)).size
  const lateSeconds = afterDue.reduce(
    (total, row) => total + row.setup_seconds + row.production_seconds,
    0,
  )
  const fittedLate = day.rows.filter((row) => row.order.late)
  const fittedSeconds = fittedLate.reduce(
    (total, row) => total + row.setup_seconds + row.production_seconds,
    0,
  )
  const free = freeSeconds(day.totals)

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Ver sequenciamento de ${weekdayName(day.date)}, ${formatCalendarDate(day.date)}`}
      className="block h-full w-full rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card
        className={cn(
          'h-full transition-colors hover:bg-muted/50',
          isToday && 'ring-2 ring-primary',
        )}
      >
        <CardHeader>
          <CardDescription className="flex items-center gap-1.5">
            <CalendarDaysIcon className="size-3.5" aria-hidden />
            {weekdayName(day.date)}
            {isToday && <Badge className="ml-auto">Hoje</Badge>}
          </CardDescription>
          <CardTitle className="text-2xl tabular-nums">{formatCalendarDate(day.date)}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{day.rows.length} OP(s)</span>
            <span className="font-medium tabular-nums">{formatNumber(day.totals.area_m2)} m²</span>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
              <span>Ocupação</span>
              <span>
                {hours(day.totals.used_seconds)} de {hours(day.totals.capacity_seconds)} ({load}%)
              </span>
            </div>
            <progress
              aria-label={`Ocupação do dia ${formatCalendarDate(day.date)}: ${load}%`}
              max={100}
              value={load}
              className="h-2 w-full appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
            />
          </div>
          {fittedLate.length > 0 && (
            <p className="flex items-center gap-1.5 rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700 tabular-nums dark:bg-red-950/40 dark:text-red-400">
              <CalendarCheckIcon className="size-3.5" aria-hidden />
              {`+${hours(fittedSeconds)} de atrasados (${new Set(fittedLate.map((row) => row.order.id)).size} OP)`}
            </p>
          )}
          <p
            className={cn(
              'flex items-center gap-1.5 text-xs font-medium tabular-nums',
              free > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground',
            )}
          >
            <HourglassIcon className="size-3.5" aria-hidden />
            {free > 0 ? `${hours(free)} livres` : 'Sem horas livres'}
          </p>
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>
              {day.rows.length === 0
                ? 'Dia sem carga'
                : `Produção ${formatDuration(day.totals.production_seconds)}`}
            </span>
            {lateCount > 0 && (
              <span className="flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                <TriangleAlertIcon className="size-3.5" aria-hidden />
                {lateCount} após a entrega ({hours(lateSeconds)})
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </button>
  )
}
