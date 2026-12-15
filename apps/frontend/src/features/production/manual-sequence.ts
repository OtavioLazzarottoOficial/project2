import { isWorkday } from '@repo/shared/week'
import type { QueueOrder } from './production-api'

/** Uma linha da tela de digitar a sequência. */
export interface ManualRow {
  order: QueueOrder
  /** Ordem digitada (texto do campo). */
  position: string
  /** Dia digitado ("aaaa-mm-dd"); vazio = automático, pela entrega. */
  date: string
}

export function initialRows(orders: QueueOrder[]): ManualRow[] {
  return orders
    .filter((order) => order.balance_qty > 0)
    .map((order, index) => ({
      order,
      position: String(index + 1),
      date: order.planned_date ?? '',
    }))
}

/** Problema de uma linha (impede salvar) ou null. */
export function rowError(row: ManualRow, referenceDate: string): string | null {
  const position = Number(row.position)

  if (row.position.trim() === '' || !Number.isInteger(position) || position < 1) {
    return 'Ordem: inteiro a partir de 1'
  }

  if (row.date && row.date < referenceDate) return 'Dia já passou'
  if (row.date && !isWorkday(row.date)) return 'Dia não é útil'

  return null
}

/** Ordena pelos números digitados; empate mantém a ordem atual da tela. */
export function sortRows(rows: ManualRow[]): ManualRow[] {
  return rows
    .map((row, index) => ({ row, index, position: Number(row.position) }))
    .sort((a, b) => a.position - b.position || a.index - b.index)
    .map(({ row }, index) => ({ ...row, position: String(index + 1) }))
}

/** Itens para salvar, na ordem digitada. */
export function manualItems(rows: ManualRow[]) {
  return sortRows(rows).map((row) => ({
    order_id: row.order.id,
    planned_date: row.date || null,
  }))
}

/** A tela tem mudança em relação à fila salva? */
export function isDirty(rows: ManualRow[], orders: QueueOrder[]) {
  const saved = initialRows(orders)

  return (
    rows.length !== saved.length ||
    sortRows(rows).some(
      (row, index) =>
        row.order.id !== saved[index]?.order.id || row.date !== saved[index]?.date,
    )
  )
}
