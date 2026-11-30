import type { DragEvent } from 'react'

/** Arrastar OPs entre o card "Para reorganizar", os atrasados e os dias. */
const MIME = 'application/x-production-orders'

export function setDraggedOrders(event: DragEvent, orderIds: string[]) {
  event.dataTransfer.setData(MIME, JSON.stringify(orderIds))
  event.dataTransfer.setData('text/plain', orderIds.join(','))
  event.dataTransfer.effectAllowed = 'move'
}

export function isOrdersDrag(event: DragEvent) {
  return event.dataTransfer.types.includes(MIME)
}

export function getDraggedOrders(event: DragEvent): string[] {
  try {
    const ids: unknown = JSON.parse(event.dataTransfer.getData(MIME) || '[]')

    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

const DAY_MS = 86_400_000

/** Dias corridos de `from` até `to` (positivo quando `to` é depois). */
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

export const daysLabel = (days: number) => (days === 1 ? '1 dia' : `${days} dias`)
