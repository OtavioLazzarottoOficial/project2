import { formatCalendarDate } from '@repo/shared/format'
import { isWorkday } from '@repo/shared/week'
import type { ProductionOrder } from './production-api'

const DAY_MS = 86_400_000
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
const daysLabel = (days: number) => (days === 1 ? '1 dia' : `${days} dias`)

export interface DayWarning {
  tone: 'error' | 'danger' | 'warning'
  text: string
}

/** Avisos do dia escolhido: fim de semana, depois da entrega, depois do prazo do lote. */
export function dayWarnings(
  date: string,
  order: Pick<ProductionOrder, 'due_date' | 'lot'>,
  lotDeadline: string | null,
): DayWarning[] {
  const warnings: DayWarning[] = []

  if (!isWorkday(date)) {
    warnings.push({ tone: 'error', text: 'Escolha um dia útil (segunda a sexta).' })
  }

  if (lotDeadline && date > lotDeadline) {
    warnings.push({
      tone: 'danger',
      text: `Excede o prazo de usinagem do lote ${order.lot} na conferência de lotes (${formatCalendarDate(lotDeadline)}) em ${daysLabel(daysBetween(lotDeadline, date))}.`,
    })
  }

  if (date > order.due_date) {
    warnings.push({
      tone: 'warning',
      text: `Fica depois da data de entrega da OP (${formatCalendarDate(order.due_date)}) em ${daysLabel(daysBetween(order.due_date, date))}.`,
    })
  }

  return warnings
}
