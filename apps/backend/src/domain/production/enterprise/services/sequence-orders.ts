import type {
  PreviousActivityStatus,
  ProductionOrder,
} from '../production-order.ts';

const STATUS_RANK: Record<PreviousActivityStatus, number> = {
  LIBERADA: 0,
  PARCIAL: 1,
  BLOQUEADA: 2,
};

const collator = new Intl.Collator('pt-BR', { numeric: true });

function compareTieBreak(a: ProductionOrder, b: ProductionOrder) {
  return (
    collator.compare(a.schedule_date, b.schedule_date) ||
    collator.compare(a.lot, b.lot) ||
    collator.compare(a.number, b.number)
  );
}

/**
 * Sequência automática (RN-006) das OPs com saldo:
 * 1. data de entrega mais antiga primeiro;
 * 2. liberadas, depois parciais, depois bloqueadas;
 * 3. OPs do mesmo componente juntas (economia de setup), grupos ordenados
 *    pela OP mais antiga de cada um;
 * 4. desempate por programação, lote e número da OP.
 */
export function sequenceOrders(orders: ProductionOrder[]): ProductionOrder[] {
  const pending = orders.filter((order) => !order.is_completed);
  const bucketKey = (order: ProductionOrder) =>
    `${order.due_date}|${STATUS_RANK[order.previous_activity_status]}|${order.component_code}`;

  const groupLeader = new Map<string, ProductionOrder>();

  for (const order of pending) {
    const key = bucketKey(order);
    const leader = groupLeader.get(key);

    if (!leader || compareTieBreak(order, leader) < 0) {
      groupLeader.set(key, order);
    }
  }

  return [...pending].sort((a, b) => {
    const byDueDate = a.due_date.localeCompare(b.due_date);

    if (byDueDate !== 0) {
      return byDueDate;
    }

    const byStatus =
      STATUS_RANK[a.previous_activity_status] -
      STATUS_RANK[b.previous_activity_status];

    if (byStatus !== 0) {
      return byStatus;
    }

    const leaderA = groupLeader.get(bucketKey(a)) as ProductionOrder;
    const leaderB = groupLeader.get(bucketKey(b)) as ProductionOrder;
    const byGroup = leaderA === leaderB ? 0 : compareTieBreak(leaderA, leaderB);

    if (byGroup !== 0) {
      return byGroup;
    }

    return compareTieBreak(a, b);
  });
}

/** Setup efetivo (RN-014): só conta quando o componente muda na fila. */
export function effectiveSetupSeconds(queue: ProductionOrder[]): number[] {
  return queue.map((order, index) =>
    index > 0 && queue[index - 1].component_code === order.component_code
      ? 0
      : order.setup_seconds,
  );
}
