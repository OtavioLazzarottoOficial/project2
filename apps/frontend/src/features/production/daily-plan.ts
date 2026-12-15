import { planProduction } from '@repo/shared/plan'
import { nextWorkday, weekOf } from '@repo/shared/week'
import type { QueueOrder } from './production-api'

/** Uma OP (ou parte dela) planejada para um dia. */
export interface PlanRow {
  order: QueueOrder
  /** Posição (base 0) da OP na fila. */
  index: number
  quantity: number
  setup_seconds: number
  production_seconds: number
  /** m² proporcional às peças do dia. */
  area_m2: number
  starts: boolean
  finishes: boolean
  /** A OP termina (no plano) depois da data de entrega. */
  late_finish: boolean
}

export interface PlanTotals {
  quantity: number
  area_m2: number
  setup_seconds: number
  production_seconds: number
  used_seconds: number
  capacity_seconds: number
}

export interface PlanDayView {
  date: string
  rows: PlanRow[]
  totals: PlanTotals
}

export interface PlanWeekView {
  start: string
  end: string
  days: PlanDayView[]
  totals: PlanTotals
}

const emptyTotals = (): PlanTotals => ({
  quantity: 0,
  area_m2: 0,
  setup_seconds: 0,
  production_seconds: 0,
  used_seconds: 0,
  capacity_seconds: 0,
})

function addTotals(target: PlanTotals, source: PlanTotals) {
  target.quantity += source.quantity
  target.area_m2 = Math.round((target.area_m2 + source.area_m2) * 100) / 100
  target.setup_seconds += source.setup_seconds
  target.production_seconds += source.production_seconds
  target.used_seconds += source.used_seconds
  target.capacity_seconds += source.capacity_seconds
}

/**
 * Como a fila é distribuída: `entrega` = cada OP no dia da entrega, como no
 * Mapa do ERP (só adianta o que não cabe no dia); `cheio` = o quanto antes,
 * enchendo cada dia (dias inteiros de trabalho e dias livres no fim).
 */
export type PlanMode = 'entrega' | 'cheio'

/**
 * OP que entra no plano diário: em dia, ou atrasada mas com um dia escolhido
 * pelo PCP (deixa de ficar nos atrasados e vai para o dia escolhido).
 */
export function isInDailyPlan(order: QueueOrder): boolean {
  if (order.on_hold) return false

  return !order.late || Boolean(order.planned_date)
}

/**
 * Plano diário da fila pela capacidade (dias úteis de segunda a sexta a
 * partir de `start_date`), agrupado em semanas para os totais.
 */
export function buildDailyPlan(
  orders: QueueOrder[],
  options: { start_date: string; capacity_seconds: number; mode?: PlanMode },
): PlanWeekView[] {
  const byDueDate = (options.mode ?? 'entrega') === 'entrega'

  const plan = planProduction(
    orders.map((order) => ({
      id: order.id,
      setup_seconds: order.effective_setup_seconds,
      piece_seconds: order.piece_seconds,
      balance_qty: order.balance_qty,
      // O dia escolhido pelo PCP manda nos dois modos; senão, a entrega (modo entrega).
      due_date: order.planned_date ?? (byDueDate ? order.due_date : undefined),
      // Dia escolhido: a OP começa exatamente nele (não é adiantada).
      fixed: Boolean(order.planned_date),
    })),
    { start_date: options.start_date, capacity_seconds: options.capacity_seconds },
  )
  const byId = new Map(orders.map((order, index) => [order.id, { order, index }]))
  const weeks: PlanWeekView[] = []

  for (const day of plan.days) {
    const rows: PlanRow[] = day.slices.flatMap((slice) => {
      const found = byId.get(slice.id)

      if (!found) return []

      const { order, index } = found
      const area =
        order.required_qty > 0 ? (order.area_m2 * slice.quantity) / order.required_qty : 0

      return [
        {
          order,
          index,
          quantity: slice.quantity,
          setup_seconds: slice.setup_seconds,
          production_seconds: slice.production_seconds,
          area_m2: Math.round(area * 100) / 100,
          starts: slice.starts,
          finishes: slice.finishes,
          late_finish: (plan.finish_by_id.get(order.id) ?? '') > order.due_date,
        },
      ]
    })

    const totals = emptyTotals()

    for (const row of rows) {
      totals.quantity += row.quantity
      totals.area_m2 = Math.round((totals.area_m2 + row.area_m2) * 100) / 100
      totals.setup_seconds += row.setup_seconds
      totals.production_seconds += row.production_seconds
    }

    totals.used_seconds = day.used_seconds
    totals.capacity_seconds = day.capacity_seconds

    const view: PlanDayView = { date: day.date, rows, totals }
    const { start, end } = weekOf(day.date)
    const current = weeks.at(-1)

    if (current?.start === start) {
      current.days.push(view)
      addTotals(current.totals, totals)
    } else {
      const week: PlanWeekView = { start, end, days: [view], totals: emptyTotals() }

      addTotals(week.totals, totals)
      weeks.push(week)
    }
  }

  return weeks
}

/** Dia com OPs atrasadas: entrega já passou e ainda há saldo. */
export interface LateDayView extends PlanDayView {
  /** Dias corridos desde a entrega até a data de referência. */
  days_late: number
}

const DAY_MS = 86_400_000

/**
 * Agrupa as OPs atrasadas (`late`) pela data de entrega original, sem
 * redistribuí-las pelos dias seguintes. Cada OP entra com todo o saldo pendente.
 */
export function buildLateDays(orders: QueueOrder[], referenceDate: string): LateDayView[] {
  const byDate = new Map<string, LateDayView>()
  const reference = Date.parse(`${referenceDate}T00:00:00Z`)

  orders.forEach((order, index) => {
    if (!order.late || order.planned_date || order.on_hold || order.balance_qty <= 0) return

    let day = byDate.get(order.due_date)

    if (!day) {
      const due = Date.parse(`${order.due_date}T00:00:00Z`)

      day = {
        date: order.due_date,
        days_late: Math.max(0, Math.round((reference - due) / DAY_MS)),
        rows: [],
        totals: emptyTotals(),
      }
      byDate.set(order.due_date, day)
    }

    const production = Math.round(order.piece_seconds * order.balance_qty)
    const area =
      order.required_qty > 0 ? (order.area_m2 * order.balance_qty) / order.required_qty : 0

    day.rows.push({
      order,
      index,
      quantity: order.balance_qty,
      setup_seconds: order.effective_setup_seconds,
      production_seconds: production,
      area_m2: Math.round(area * 100) / 100,
      starts: true,
      finishes: true,
      late_finish: true,
    })
    day.totals.quantity += order.balance_qty
    day.totals.area_m2 = Math.round((day.totals.area_m2 + area) * 100) / 100
    day.totals.setup_seconds += order.effective_setup_seconds
    day.totals.production_seconds += production
    day.totals.used_seconds += order.effective_setup_seconds + production
  })

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/** Horas úteis que sobram no dia (capacidade − carga planejada). */
export function freeSeconds(totals: PlanTotals): number {
  return Math.max(0, totals.capacity_seconds - totals.used_seconds)
}

/**
 * Completa a última semana do plano até sexta com dias sem carga, para que a
 * capacidade livre desses dias também apareça.
 */
export function fillLastWeek(weeks: PlanWeekView[], capacitySeconds: number): PlanWeekView[] {
  const last = weeks.at(-1)
  const lastDay = last?.days.at(-1)

  if (!last || !lastDay) return weeks

  const days = [...last.days]
  const totals = { ...last.totals }

  for (let date = nextWorkday(lastDay.date); date <= last.end; date = nextWorkday(date)) {
    days.push({ date, rows: [], totals: { ...emptyTotals(), capacity_seconds: capacitySeconds } })
    totals.capacity_seconds += capacitySeconds
  }

  return [...weeks.slice(0, -1), { ...last, days, totals }]
}

/**
 * Acrescenta semanas vazias (segunda a sexta) depois da última, para o PCP
 * ter onde soltar OPs ao reorganizar (o que transborda vai para lá).
 */
export function appendEmptyWeeks(
  weeks: PlanWeekView[],
  capacitySeconds: number,
  count = 1,
): PlanWeekView[] {
  const lastDay = weeks.at(-1)?.days.at(-1)

  if (!lastDay) return weeks

  const extra: PlanWeekView[] = []
  let date = nextWorkday(weeks.at(-1)?.end ?? lastDay.date)

  for (let index = 0; index < count; index++) {
    const { start, end } = weekOf(date)
    const week: PlanWeekView = { start, end, days: [], totals: emptyTotals() }

    for (; date <= end; date = nextWorkday(date)) {
      week.days.push({
        date,
        rows: [],
        totals: { ...emptyTotals(), capacity_seconds: capacitySeconds },
      })
      week.totals.capacity_seconds += capacitySeconds
    }

    extra.push(week)
  }

  return [...weeks, ...extra]
}

/** Onde uma OP atrasada foi encaixada. */
export interface LatePlacement {
  date: string
  quantity: number
}

export interface LateFit {
  /** Linhas atrasadas encaixadas em cada dia do plano. */
  rows_by_date: Map<string, PlanRow[]>
  /** Encaixes de cada OP atrasada (por id). */
  placements_by_order: Map<string, LatePlacement[]>
  /** Tempo atrasado que não coube nas horas livres. */
  unfitted_seconds: number
}

/**
 * Sugere o encaixe das OPs atrasadas (da entrega mais antiga para a mais nova)
 * apenas nas horas livres dos dias do plano, sem mover as OPs em dia. O setup
 * não é dividido; as peças podem ser divididas entre dias.
 */
export function fitLateDays(lateDays: LateDayView[], planDays: PlanDayView[]): LateFit {
  const free = planDays.map((day) => freeSeconds(day.totals))
  const rows_by_date = new Map<string, PlanRow[]>()
  const placements_by_order = new Map<string, LatePlacement[]>()
  let unfitted_seconds = 0

  for (const lateDay of lateDays) {
    for (const row of lateDay.rows) {
      const { order } = row
      const piece = order.piece_seconds
      let quantity = row.quantity
      let setup = row.setup_seconds
      let started = false

      for (let i = 0; i < planDays.length && quantity > 0; i++) {
        if (free[i] < setup + Math.max(piece, 1)) continue

        const fit = piece > 0 ? Math.floor((free[i] - setup + 1e-9) / piece) : quantity
        const take = Math.min(fit, quantity)
        const production = Math.round(take * piece)
        const area = order.required_qty > 0 ? (order.area_m2 * take) / order.required_qty : 0
        const date = planDays[i].date

        quantity -= take
        free[i] -= setup + production

        const dayRows = rows_by_date.get(date) ?? []

        dayRows.push({
          order,
          index: row.index,
          quantity: take,
          setup_seconds: setup,
          production_seconds: production,
          area_m2: Math.round(area * 100) / 100,
          starts: !started,
          finishes: quantity === 0,
          late_finish: true,
        })
        rows_by_date.set(date, dayRows)

        const placements = placements_by_order.get(order.id) ?? []

        placements.push({ date, quantity: take })
        placements_by_order.set(order.id, placements)
        setup = 0
        started = true
      }

      if (quantity > 0) {
        unfitted_seconds += setup + Math.round(quantity * piece)
      }
    }
  }

  return { rows_by_date, placements_by_order, unfitted_seconds }
}

/** Soma as linhas atrasadas encaixadas aos dias (e semanas) do plano. */
export function applyLateFit(weeks: PlanWeekView[], fit: LateFit): PlanWeekView[] {
  return weeks.map((week) => {
    const weekTotals = { ...week.totals }
    const days = week.days.map((day) => {
      const extra = fit.rows_by_date.get(day.date)

      if (!extra?.length) return day

      const totals = { ...day.totals }

      for (const row of extra) {
        const used = row.setup_seconds + row.production_seconds
        const area = Math.round(row.area_m2 * 100) / 100

        totals.quantity += row.quantity
        totals.area_m2 = Math.round((totals.area_m2 + area) * 100) / 100
        totals.setup_seconds += row.setup_seconds
        totals.production_seconds += row.production_seconds
        totals.used_seconds += used
        weekTotals.quantity += row.quantity
        weekTotals.area_m2 = Math.round((weekTotals.area_m2 + area) * 100) / 100
        weekTotals.setup_seconds += row.setup_seconds
        weekTotals.production_seconds += row.production_seconds
        weekTotals.used_seconds += used
      }

      return { ...day, rows: [...day.rows, ...extra], totals }
    })

    return { ...week, days, totals: weekTotals }
  })
}
