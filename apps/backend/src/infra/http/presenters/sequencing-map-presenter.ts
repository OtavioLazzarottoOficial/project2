import type { Machine } from '../../../domain/production/enterprise/machine.ts';
import type { CalendarDate } from '../../../domain/production/enterprise/object-values/calendar-date.ts';
import type {
  GroupTotals,
  SequencingMap,
} from '../../../domain/production/enterprise/services/build-sequencing-map.ts';
import { MachinePresenter } from './machine-presenter.ts';
import { ProductionOrderPresenter } from './production-order-presenter.ts';

const round = (value: number, digits = 4) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

function totalsToHTTP(totals: GroupTotals) {
  return {
    ...totals,
    area_m2: round(totals.area_m2),
    setup_seconds: round(totals.setup_seconds, 1),
    piece_seconds: round(totals.piece_seconds, 1),
  };
}

export class SequencingMapPresenter {
  static toHTTP(params: {
    machine: Machine;
    map: SequencingMap;
    from: CalendarDate;
    to: CalendarDate;
    reference_date: CalendarDate;
  }) {
    const { machine, map, from, to, reference_date } = params;

    return {
      machine: MachinePresenter.toHTTP(machine),
      from,
      to,
      reference_date,
      groups: map.groups.map((group) => ({
        due_date: group.due_date,
        late: group.late,
        orders: group.orders.map((order) =>
          ProductionOrderPresenter.toHTTP(order, reference_date),
        ),
        totals: totalsToHTTP(group.totals),
      })),
      totals: totalsToHTTP(map.totals),
      by_date: map.by_date,
      by_lot: map.by_lot,
      sawmill: map.sawmill.map((item) => ({
        gauge: item.gauge,
        required_m3: round(item.required_m3),
        produced_m3: round(item.produced_m3),
        balance_m3: round(item.balance_m3),
      })),
    };
  }
}
