import { buildDailyPlan, buildLateDays, isInDailyPlan, type PlanRow } from './daily-plan'
import type { QueueOrder } from './production-api'

export interface SequencePrintSection {
  /** `late` = atrasadas sem dia escolhido; `day` = dia do plano; `hold` = Para reorganizar. */
  kind: 'late' | 'day' | 'hold'
  /** Dia (late: entrega original; day: dia planejado; hold: vazio). */
  date: string
  rows: PlanRow[]
  quantity: number
  used_seconds: number
}

/**
 * Algumas OPs vieram do PDF com o resumo por data colado antes do produto
 * ("16/11/2026 80,0 … 9668 - Criado Mudo …"): mostra só o produto.
 */
export function cleanProduct(product: string) {
  if (!/^\d{2}\/\d{2}\/\d{4}\s/.test(product)) return product

  const match = [...product.matchAll(/\d+[A-Z]? - /g)].at(-1)

  return match?.index === undefined ? product : product.slice(match.index)
}

function holdRow(order: QueueOrder, index: number): PlanRow {
  const production = Math.round(order.piece_seconds * order.balance_qty)
  const area = order.required_qty > 0 ? (order.area_m2 * order.balance_qty) / order.required_qty : 0

  return {
    order,
    index,
    quantity: order.balance_qty,
    setup_seconds: order.effective_setup_seconds,
    production_seconds: production,
    area_m2: Math.round(area * 100) / 100,
    starts: true,
    finishes: true,
    late_finish: order.late,
  }
}

function section(kind: SequencePrintSection['kind'], date: string, rows: PlanRow[]) {
  return {
    kind,
    date,
    rows,
    quantity: rows.reduce((total, row) => total + row.quantity, 0),
    used_seconds: rows.reduce(
      (total, row) => total + row.setup_seconds + row.production_seconds,
      0,
    ),
  }
}

/**
 * O sequenciamento como está na tela, para imprimir: as atrasadas que ainda
 * não têm dia, depois cada dia do plano (com o dia escolhido pelo PCP e as OPs
 * empurradas), e por fim as OPs em "Para reorganizar". Dias sem OPs ficam de fora.
 */
export function buildSequencePrint(
  orders: QueueOrder[],
  referenceDate: string,
  capacitySeconds: number,
): SequencePrintSection[] {
  const late = buildLateDays(orders, referenceDate).map((day) =>
    section('late', day.date, day.rows),
  )
  const days = buildDailyPlan(orders.filter(isInDailyPlan), {
    start_date: referenceDate,
    capacity_seconds: capacitySeconds,
  })
    .flatMap((week) => week.days)
    .filter((day) => day.rows.length > 0)
    .map((day) => section('day', day.date, day.rows))
  const holdRows = orders.flatMap((order, index) =>
    order.on_hold && order.balance_qty > 0 ? [holdRow(order, index)] : [],
  )

  return [...late, ...days, ...(holdRows.length > 0 ? [section('hold', '', holdRows)] : [])]
}

export interface MachineSequence {
  id: string
  name: string
  capacity_seconds: number
  reference_date: string
  sections: SequencePrintSection[]
}

export interface DayAcrossMachines {
  date: string
  machines: { machine: MachineSequence; section: SequencePrintSection | undefined }[]
}

/** Dias (do plano) que aparecem em ao menos uma das máquinas, em ordem. */
export function plannedDays(machines: MachineSequence[]) {
  const dates = machines.flatMap((machine) =>
    machine.sections.filter((section) => section.kind === 'day').map((section) => section.date),
  )

  return [...new Set(dates)].sort()
}

/**
 * Várias máquinas lado a lado na folha: para cada dia, o bloco de cada máquina
 * (na ordem escolhida). Com `day`, só aquele dia. Máquinas sem OPs no dia vêm
 * com `section` vazio, para a folha dizer que não há nada programado.
 */
export function groupSequenceByDay(machines: MachineSequence[], day?: string) {
  const dates = day ? [day] : plannedDays(machines)

  return dates.map<DayAcrossMachines>((date) => ({
    date,
    machines: machines.map((machine) => ({
      machine,
      section: machine.sections.find((section) => section.kind === 'day' && section.date === date),
    })),
  }))
}
