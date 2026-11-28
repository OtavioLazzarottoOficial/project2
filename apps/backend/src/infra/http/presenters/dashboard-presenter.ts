import type { MachineDashboard } from '../../../domain/production/application/usecases/fetch-production-dashboard-usecase.ts';
import type { CalendarDate } from '../../../domain/production/enterprise/object-values/calendar-date.ts';
import { MachinePresenter } from './machine-presenter.ts';

const round = (value: number) => Math.round(value * 100) / 100;

export class DashboardPresenter {
  static toHTTP(data: {
    reference_date: CalendarDate;
    machines: MachineDashboard[];
  }) {
    return {
      reference_date: data.reference_date,
      machines: data.machines.map((item) => ({
        machine: MachinePresenter.toHTTP(item.machine),
        pending: { ...item.pending, area_m2: round(item.pending.area_m2) },
        next_order: item.next_order && {
          id: item.next_order.id.toString(),
          number: item.next_order.number,
          product: item.next_order.product,
          component: item.next_order.component,
          due_date: item.next_order.due_date,
          balance_qty: item.next_order.balance_qty,
          late: item.next_order.isLate(data.reference_date),
        },
        next_due_date: item.next_due_date,
        week: {
          ...item.week,
          area_m2: round(item.week.area_m2),
          produced_area_m2: round(item.week.produced_area_m2),
        },
        plan: item.plan,
        produced_today: item.produced_today,
      })),
    };
  }
}
