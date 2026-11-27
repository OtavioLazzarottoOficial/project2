import type { ProductionOrder } from '../../enterprise/production-order.ts';

const collator = new Intl.Collator('pt-BR', { numeric: true });

/** Ordem da fila: posição definida; sem posição (0) ao final, por entrega. */
export function sortByQueuePosition(orders: ProductionOrder[]) {
  const rank = (order: ProductionOrder) =>
    order.sequence > 0 ? order.sequence : Number.MAX_SAFE_INTEGER;

  return [...orders].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.due_date.localeCompare(b.due_date) ||
      collator.compare(a.number, b.number),
  );
}
