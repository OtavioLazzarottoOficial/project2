import { buildDailyPlan, buildLateDays, isInDailyPlan } from './daily-plan'
import { type LotExtras, lotKey, type LotSchedule } from './lot-schedules-api'
import type { FactoryCapacity, Machine, QueueOrder } from './production-api'

export interface MachineQueue {
  machine: Machine
  orders: QueueOrder[]
  reference_date: string
  capacity: FactoryCapacity
}

/** OP pendente com o dia em que o sequenciamento a termina. */
export interface PlannedOrder {
  order: QueueOrder
  machine: Machine
  /** Dia em que termina no plano; null quando a entrega já venceu (fica nos atrasados). */
  finish: string | null
  overdue: boolean
}

export type LotStatus =
  | 'confirmed' // ok dado pelo PCP (joinha), mesmo com saldo no sequenciamento
  | 'completed' // o lote teve OPs e nenhuma está mais pendente nas máquinas
  | 'late' // o sequenciamento termina depois da data Usi da planilha
  | 'overdue' // há OPs do lote com entrega vencida (fora do plano)
  | 'divergent' // planilha diz "ok", mas ainda há OPs com saldo
  | 'on_time'
  | 'done'
  | 'no_orders' // tem prazo, mas nenhuma OP pendente do lote no sequenciamento
  | 'no_date' // a planilha não tem data válida na coluna Usi

export interface LotConference {
  key: string
  line: string
  lot: string
  products: string[]
  quantity: number | null
  /** Todas as linhas do lote estão "ok" na usinagem. */
  target_done: boolean
  /** Data Usi da planilha (a mais cedo, se o lote aparece em mais de uma linha). */
  deadline: string | null
  /** Valores da coluna Usi como estavam na planilha. */
  raw_targets: string[]
  orders: PlannedOrder[]
  /** Último dia do sequenciamento entre todas as máquinas. */
  finish: string | null
  status: LotStatus
  /** late: dias de atraso; on_time: dias de folga. */
  days: number
  machines: string[]
  /** Linhas da planilha do lote (prazos de todos os setores). */
  rows: LotSchedule[]
  /** O PCP deu ok no lote. */
  confirmed: boolean
}

/**
 * Prazo da usinagem (coluna Usi da planilha) de cada lote: a data mais cedo
 * entre as linhas do lote que ainda não saíram. Chave = número do lote.
 */
export function lotDeadlines(schedules: LotSchedule[]): Map<string, string> {
  const deadlines = new Map<string, string>()

  for (const schedule of schedules) {
    const target = schedule.sectors.usinagem

    if (target?.status !== 'DATE' || !target.date) continue

    const current = deadlines.get(schedule.lot)

    if (!current || target.date < current) {
      deadlines.set(schedule.lot, target.date)
    }
  }

  return deadlines
}

const DAY_MS = 86_400_000
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)

/** Plano de cada máquina: dia de término de cada OP (atrasadas ficam sem dia). */
export function planOrders(queues: MachineQueue[]): PlannedOrder[] {
  return queues.flatMap(({ machine, orders, reference_date, capacity }) => {
    const finishById = new Map<string, string>()
    const weeks = buildDailyPlan(
      orders.filter(isInDailyPlan),
      { start_date: reference_date, capacity_seconds: capacity.daily_seconds },
    )

    for (const day of weeks.flatMap((week) => week.days)) {
      for (const row of day.rows) {
        if (row.finishes) finishById.set(row.order.id, day.date)
      }
    }

    const late = new Set(
      buildLateDays(orders, reference_date).flatMap((day) => day.rows.map((row) => row.order.id)),
    )

    return orders
      .filter((order) => order.balance_qty > 0)
      .map((order) => ({
        order,
        machine,
        finish: late.has(order.id) ? null : (finishById.get(order.id) ?? null),
        overdue: late.has(order.id),
      }))
  })
}

/**
 * Conferência da usinagem: para cada lote da planilha, compara a data da
 * coluna Usi com o dia em que o sequenciamento termina o lote em todas as
 * máquinas.
 */
export function buildLotConference(
  schedules: LotSchedule[],
  queues: MachineQueue[],
  extras: Partial<LotExtras> = {},
): LotConference[] {
  const planned = planOrders(queues)
  const byLot = new Map<string, PlannedOrder[]>()

  for (const item of planned) {
    const list = byLot.get(item.order.lot) ?? []

    list.push(item)
    byLot.set(item.order.lot, list)
  }

  const groups = new Map<string, LotSchedule[]>()

  for (const schedule of schedules) {
    const key = `${schedule.line}::${schedule.lot}`

    groups.set(key, [...(groups.get(key) ?? []), schedule])
  }

  const result: LotConference[] = []

  for (const [key, rows] of groups) {
    const { line, lot } = rows[0]
    const targets = rows.map((row) => row.sectors.usinagem)
    const target_done = targets.every((target) => target?.status === 'DONE')
    const deadline =
      targets
        .filter((target) => target?.status === 'DATE' && target.date)
        .map((target) => target?.date as string)
        .sort()[0] ?? null
    const orders = [...(byLot.get(lot) ?? [])].sort(
      (a, b) =>
        Number(a.overdue) - Number(b.overdue) ||
        (a.finish ?? '').localeCompare(b.finish ?? '') ||
        a.machine.name.localeCompare(b.machine.name, 'pt-BR'),
    )
    const finishes = orders.flatMap((item) => (item.finish ? [item.finish] : []))
    const finish = finishes.length ? finishes.sort().at(-1)! : null
    let status: LotStatus
    let days = 0

    const confirmed = extras.confirmed?.has(lotKey(line, lot)) ?? false
    const counts = extras.lotOrders?.get(lot)
    const allProduced = orders.length === 0 && (counts?.total ?? 0) > 0

    if (confirmed) {
      status = 'confirmed'
    } else if (target_done) {
      status = orders.length ? 'divergent' : 'done'
    } else if (allProduced) {
      status = 'completed'
    } else if (!deadline) {
      status = 'no_date'
    } else if (orders.length === 0) {
      status = 'no_orders'
    } else if (orders.some((item) => item.overdue)) {
      status = 'overdue'
    } else {
      days = daysBetween(deadline, finish ?? deadline)
      status = days > 0 ? 'late' : 'on_time'
      days = Math.abs(days)
    }

    const quantities = rows.map((row) => row.quantity)

    result.push({
      key,
      line,
      lot,
      products: [...new Set(rows.map((row) => row.product))],
      quantity: quantities.every((value) => value === null)
        ? null
        : quantities.reduce<number>((sum, value) => sum + (value ?? 0), 0),
      target_done,
      deadline,
      raw_targets: targets.map((target) => target?.raw ?? ''),
      orders,
      finish,
      status,
      days,
      machines: [...new Set(orders.map((item) => item.machine.name))].sort((a, b) =>
        a.localeCompare(b, 'pt-BR'),
      ),
      rows,
      confirmed,
    })
  }

  return result.sort(
    (a, b) =>
      (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') ||
      a.lot.localeCompare(b.lot, 'pt-BR', { numeric: true }),
  )
}
