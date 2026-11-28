import { weekOf } from '@repo/shared/week'
import type { QueueOrder } from './production-api'

export interface DayTotals {
  area_m2: number
  previous_activity_qty: number
  required_qty: number
  produced_qty: number
  balance_qty: number
  pieces_per_cycle: number
  /** Soma do setup cadastrado, como no total do PDF. */
  setup_seconds: number
  /** Setup que realmente acontece na sequência (componente repetido não conta). */
  effective_setup_seconds: number
  piece_seconds: number
  production_seconds: number
}

export interface QueueDay {
  due_date: string
  /** Posição (base 0) da primeira OP do bloco na fila. */
  start_index: number
  /** O dia já apareceu antes na fila (reordenação manual intercalou datas). */
  continuation: boolean
  late: boolean
  orders: QueueOrder[]
  totals: DayTotals
}

function sumTotals(orders: QueueOrder[]): DayTotals {
  const sum = (pick: (order: QueueOrder) => number) =>
    orders.reduce((total, order) => total + pick(order), 0)

  return {
    area_m2: Math.round(sum((order) => order.area_m2) * 100) / 100,
    previous_activity_qty: sum((order) => order.previous_activity_qty),
    required_qty: sum((order) => order.required_qty),
    produced_qty: sum((order) => order.produced_qty),
    balance_qty: sum((order) => order.balance_qty),
    pieces_per_cycle: sum((order) => order.pieces_per_cycle),
    setup_seconds: sum((order) => order.setup_seconds),
    effective_setup_seconds: sum((order) => order.effective_setup_seconds),
    piece_seconds: Math.round(sum((order) => order.piece_seconds)),
    production_seconds: sum((order) => order.production_seconds),
  }
}

/**
 * Agrupa a fila por data de entrega, como o Mapa de Sequenciamento do PDF,
 * sem mudar a ordem de execução: cada bloco é uma sequência de OPs seguidas
 * com a mesma entrega.
 */
export function groupQueueByDay(orders: QueueOrder[]): QueueDay[] {
  const days: QueueDay[] = []
  const seen = new Set<string>()

  orders.forEach((order, index) => {
    const current = days.at(-1)

    if (current && current.due_date === order.due_date) {
      current.orders.push(order)
      return
    }

    days.push({
      due_date: order.due_date,
      start_index: index,
      continuation: seen.has(order.due_date),
      late: false,
      orders: [order],
      totals: sumTotals([]),
    })
    seen.add(order.due_date)
  })

  for (const day of days) {
    day.late = day.orders.some((order) => order.late)
    day.totals = sumTotals(day.orders)
  }

  return days
}

export interface QueueWeek {
  /** Segunda-feira da semana. */
  start: string
  /** Domingo da semana. */
  end: string
  /** A semana já apareceu antes na fila (reordenação manual intercalou datas). */
  continuation: boolean
  days: QueueDay[]
  totals: DayTotals
}

/**
 * Junta os dias seguidos da mesma semana (segunda a sexta; entregas no fim de semana entram na semana) para mostrar o
 * total semanal, mantendo a ordem da fila.
 */
export function groupDaysByWeek(days: QueueDay[]): QueueWeek[] {
  const weeks: QueueWeek[] = []
  const seen = new Set<string>()

  for (const day of days) {
    const { start, end } = weekOf(day.due_date)
    const current = weeks.at(-1)

    if (current && current.start === start) {
      current.days.push(day)
      continue
    }

    weeks.push({ start, end, continuation: seen.has(start), days: [day], totals: sumTotals([]) })
    seen.add(start)
  }

  for (const week of weeks) {
    week.totals = sumTotals(week.days.flatMap((day) => day.orders))
  }

  return weeks
}
