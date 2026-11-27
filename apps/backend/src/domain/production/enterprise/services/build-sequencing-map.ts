import type { CalendarDate } from '../object-values/calendar-date.ts';
import type { ProductionOrder } from '../production-order.ts';

export interface QuantityTotals {
  required_qty: number;
  produced_qty: number;
  balance_qty: number;
  production_seconds: number;
}

export interface GroupTotals extends QuantityTotals {
  area_m2: number;
  previous_activity_qty: number;
  pieces_per_cycle: number;
  setup_seconds: number;
  piece_seconds: number;
}

export interface SequencingMapGroup {
  due_date: CalendarDate;
  late: boolean;
  orders: ProductionOrder[];
  totals: GroupTotals;
}

export interface SequencingMap {
  groups: SequencingMapGroup[];
  totals: GroupTotals;
  by_date: Array<QuantityTotals & { due_date: CalendarDate; late: boolean }>;
  by_lot: Array<
    QuantityTotals & { schedule_date: CalendarDate; lot: string; late: boolean }
  >;
  sawmill: Array<{
    gauge: string;
    required_m3: number;
    produced_m3: number;
    balance_m3: number;
  }>;
}

const collator = new Intl.Collator('pt-BR', { numeric: true });

const NO_GAUGE = 'Sem bitola';

function emptyTotals(): GroupTotals {
  return {
    area_m2: 0,
    previous_activity_qty: 0,
    required_qty: 0,
    produced_qty: 0,
    balance_qty: 0,
    pieces_per_cycle: 0,
    setup_seconds: 0,
    piece_seconds: 0,
    production_seconds: 0,
  };
}

function addOrder(totals: GroupTotals, order: ProductionOrder) {
  totals.area_m2 += order.area_m2;
  totals.previous_activity_qty += order.previous_activity_qty;
  totals.required_qty += order.required_qty;
  totals.produced_qty += order.produced_qty;
  totals.balance_qty += order.balance_qty;
  totals.pieces_per_cycle += order.pieces_per_cycle;
  totals.setup_seconds += order.setup_seconds;
  totals.piece_seconds += order.piece_seconds;
  totals.production_seconds += order.production_seconds;
}

function quantityOnly(totals: GroupTotals): QuantityTotals {
  return {
    required_qty: totals.required_qty,
    produced_qty: totals.produced_qty,
    balance_qty: totals.balance_qty,
    production_seconds: totals.production_seconds,
  };
}

/** Ordem dentro do grupo: fila sequenciada, OPs concluídas/sem posição ao final. */
function compareInsideGroup(a: ProductionOrder, b: ProductionOrder) {
  const rank = (order: ProductionOrder) =>
    order.is_completed || order.sequence === 0
      ? Number.MAX_SAFE_INTEGER
      : order.sequence;

  return (
    rank(a) - rank(b) ||
    collator.compare(a.lot, b.lot) ||
    collator.compare(a.number, b.number)
  );
}

/**
 * Monta o Mapa de Sequenciamento (RF-009): grupos por data de entrega com
 * totais, total geral, resumo por data, por lote e para a serraria (m³).
 */
export function buildSequencingMap(
  orders: ProductionOrder[],
  reference_date: CalendarDate,
): SequencingMap {
  const byDueDate = new Map<CalendarDate, ProductionOrder[]>();
  const byLot = new Map<
    string,
    { schedule_date: CalendarDate; lot: string; orders: ProductionOrder[] }
  >();
  const byGauge = new Map<
    string,
    { required_m3: number; produced_m3: number; balance_m3: number }
  >();
  const totals = emptyTotals();

  for (const order of orders) {
    byDueDate.set(order.due_date, [
      ...(byDueDate.get(order.due_date) ?? []),
      order,
    ]);

    const lotKey = `${order.schedule_date}|${order.lot}`;
    const lotGroup = byLot.get(lotKey) ?? {
      schedule_date: order.schedule_date,
      lot: order.lot,
      orders: [],
    };

    lotGroup.orders.push(order);
    byLot.set(lotKey, lotGroup);

    const gauge = order.gauge ?? NO_GAUGE;
    const volume = byGauge.get(gauge) ?? {
      required_m3: 0,
      produced_m3: 0,
      balance_m3: 0,
    };

    volume.required_m3 += order.volumeM3(order.required_qty);
    volume.produced_m3 += order.volumeM3(order.produced_qty);
    volume.balance_m3 += order.volumeM3(order.balance_qty);
    byGauge.set(gauge, volume);

    addOrder(totals, order);
  }

  const groups = [...byDueDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([due_date, groupOrders]) => {
      const groupTotals = emptyTotals();

      groupOrders.forEach((order) => addOrder(groupTotals, order));

      return {
        due_date,
        late: groupOrders.some((order) => order.isLate(reference_date)),
        orders: [...groupOrders].sort(compareInsideGroup),
        totals: groupTotals,
      };
    });

  const by_lot = [...byLot.values()]
    .sort(
      (a, b) =>
        a.schedule_date.localeCompare(b.schedule_date) ||
        collator.compare(a.lot, b.lot),
    )
    .map((lotGroup) => {
      const lotTotals = emptyTotals();

      lotGroup.orders.forEach((order) => addOrder(lotTotals, order));

      return {
        schedule_date: lotGroup.schedule_date,
        lot: lotGroup.lot,
        late: lotGroup.orders.some((order) => order.isLate(reference_date)),
        ...quantityOnly(lotTotals),
      };
    });

  const sawmill = [...byGauge.entries()]
    .sort(([a], [b]) => collator.compare(a, b))
    .map(([gauge, volume]) => ({ gauge, ...volume }));

  return {
    groups,
    totals,
    by_date: groups.map((group) => ({
      due_date: group.due_date,
      late: group.late,
      ...quantityOnly(group.totals),
    })),
    by_lot,
    sawmill,
  };
}
