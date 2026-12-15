import { addDays, firstWorkdayFrom, isWorkday } from '@repo/shared/week'
import { isInDailyPlan, type PlanDayView, type PlanMode, type PlanRow } from './daily-plan'
import type { QueueOrder } from './production-api'

/**
 * OPs que o PCP pode ordenar dentro de um dia: as que começam no dia. Ficam
 * de fora a continuação de uma OP do dia anterior e as atrasadas só
 * encaixadas nas horas livres (essas se ordenam no card de atrasados).
 */
export function sequenceRows(day: PlanDayView, isLateDay: boolean): PlanRow[] {
  const seen = new Set<string>()

  return day.rows.filter((row) => {
    if (!row.starts || seen.has(row.order.id)) return false
    if (!isLateDay && !isInDailyPlan(row.order)) return false

    seen.add(row.order.id)

    return true
  })
}

function lastWorkdayUntil(date: string) {
  let day = date

  while (!isWorkday(day)) day = addDays(day, -1)

  return day
}

/** Dia em que o plano por entrega quer a OP (dia escolhido ou entrega). */
export function planTarget(order: QueueOrder, referenceDate: string) {
  const start = firstWorkdayFrom(referenceDate)
  const target = lastWorkdayUntil(order.planned_date ?? order.due_date)

  return target < start ? start : target
}

export interface DayOrderRequest {
  order_ids: string[]
  pin?: { date: string; order_ids: string[] }
}

/**
 * Pedido para gravar a nova ordem das OPs de um dia. O plano põe primeiro as
 * OPs com dia fixo e, no modo por entrega, segue o dia da entrega antes da
 * fila. Se a ordem digitada contraria isso (ex.: uma OP sem dia fixo antes de
 * uma fixada, ou uma adiantada de outra entrega passando à frente), as OPs do
 * dia são fixadas neste dia para a ordem valer.
 */
export function dayOrderRequest(
  ordered: QueueOrder[],
  options: { date: string; referenceDate: string; mode: PlanMode; isLateDay: boolean },
): DayOrderRequest {
  const order_ids = ordered.map((order) => order.id)

  if (options.isLateDay) return { order_ids }

  const targets = ordered.map((order) => planTarget(order, options.referenceDate))
  const fixedAfterFlexible = (isFixed: (order: QueueOrder, index: number) => boolean) =>
    ordered.some(
      (order, index) =>
        isFixed(order, index) && ordered.slice(0, index).some((o, i) => !isFixed(o, i)),
    )
  const targetsOutOfOrder =
    options.mode === 'entrega' &&
    targets.some((target, index) => index > 0 && target < targets[index - 1])
  const alreadyFixed = (order: QueueOrder) => Boolean(order.planned_date)

  if (!targetsOutOfOrder && !fixedAfterFlexible(alreadyFixed)) return { order_ids }

  // Primeiro tenta fixar só as OPs de outra entrega; se mesmo assim uma fixada
  // ficar depois de uma sem dia fixo, fixa todas as do dia.
  const minimal = new Set(
    ordered
      .filter((_, index) => targetsOutOfOrder && targets[index] !== options.date)
      .map((order) => order.id),
  )
  const minimalWorks =
    minimal.size > 0 && !fixedAfterFlexible((order) => alreadyFixed(order) || minimal.has(order.id))
  const pinned = minimalWorks
    ? ordered.filter((order) => minimal.has(order.id) && order.planned_date !== options.date)
    : ordered.filter((order) => order.planned_date !== options.date)

  return pinned.length
    ? { order_ids, pin: { date: options.date, order_ids: pinned.map((order) => order.id) } }
    : { order_ids }
}

/** Ordena pela prioridade digitada (1 = primeira); empate mantém a ordem atual. */
export function sortByPriority<T>(items: T[], priorities: number[]): T[] {
  return items
    .map((item, index) => ({ item, index, priority: priorities[index] }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map(({ item }) => item)
}

/** Move o item da posição `from` para `to` (base 0). */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items]
  const [item] = next.splice(from, 1)

  next.splice(Math.min(Math.max(to, 0), next.length), 0, item)

  return next
}
