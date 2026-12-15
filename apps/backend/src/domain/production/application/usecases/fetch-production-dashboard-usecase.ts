import { Injectable } from '@nestjs/common';
import { planProduction } from '@repo/shared/plan';
import { weekOf } from '@repo/shared/week';
import { right, type Either } from '../../../../core/either.ts';
import type { Machine } from '../../enterprise/machine.ts';
import type { CalendarDate } from '../../enterprise/object-values/calendar-date.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { effectiveSetupSeconds } from '../../enterprise/services/sequence-orders.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { sortByQueuePosition } from './sort-by-queue-position.ts';

export interface FetchProductionDashboardUseCaseRequest {
  /** "Hoje" na fábrica: define atraso e a semana corrente. */
  reference_date: CalendarDate;
  /** Início e fim (exclusivo) de hoje no fuso da fábrica, para os apontamentos. */
  today: { from: Date; to: Date };
  /** Segundos úteis por dia (horas × produtividade) para o plano diário. */
  daily_capacity_seconds: number;
}

/** Previsão da fila pela capacidade diária (segunda a sexta, a partir de hoje). */
export interface PlanSummary {
  /** Dias úteis de carga (fração: 2,5 = dois dias e meio). */
  workdays: number;
  /** Dia em que a última OP da fila termina; null com fila vazia. */
  finish_date: CalendarDate | null;
  /** OPs previstas para terminar depois da data de entrega. */
  late_orders: number;
  /** Ocupação planejada do primeiro dia (hoje ou próximo dia útil), em segundos. */
  first_day_seconds: number;
}

export interface PendingSummary {
  orders: number;
  balance_qty: number;
  /** m² proporcional ao saldo (m² da OP × Sal / Nec). */
  area_m2: number;
  production_seconds: number;
  /** Setup efetivo na ordem atual da fila (RN-014). */
  setup_seconds: number;
  late_orders: number;
  late_balance_qty: number;
  released: number;
  partial: number;
  blocked: number;
}

export interface WeekSummary {
  from: CalendarDate;
  to: CalendarDate;
  orders: number;
  completed_orders: number;
  required_qty: number;
  produced_qty: number;
  balance_qty: number;
  area_m2: number;
  /** m² proporcional ao realizado (m² da OP × Rea / Nec). */
  produced_area_m2: number;
}

export interface MachineDashboard {
  machine: Machine;
  pending: PendingSummary;
  /** Primeira OP da fila (próxima a produzir). */
  next_order: ProductionOrder | null;
  next_due_date: CalendarDate | null;
  week: WeekSummary;
  plan: PlanSummary;
  produced_today: number;
}

export type FetchProductionDashboardUseCaseResponse = Either<
  null,
  { reference_date: CalendarDate; machines: MachineDashboard[] }
>;

const share = (order: ProductionOrder, quantity: number) =>
  order.required_qty > 0 ? (order.area_m2 * quantity) / order.required_qty : 0;

function summarizePending(
  queue: ProductionOrder[],
  reference_date: CalendarDate,
): PendingSummary {
  const setups = effectiveSetupSeconds(queue);
  const late = queue.filter((order) => order.isLate(reference_date));
  const status = (value: string) =>
    queue.filter((order) => order.previous_activity_status === value).length;

  return {
    orders: queue.length,
    balance_qty: queue.reduce((sum, order) => sum + order.balance_qty, 0),
    area_m2: queue.reduce(
      (sum, order) => sum + share(order, order.balance_qty),
      0,
    ),
    production_seconds: queue.reduce(
      (sum, order) => sum + order.production_seconds,
      0,
    ),
    setup_seconds: setups.reduce((sum, seconds) => sum + seconds, 0),
    late_orders: late.length,
    late_balance_qty: late.reduce((sum, order) => sum + order.balance_qty, 0),
    released: status('LIBERADA'),
    partial: status('PARCIAL'),
    blocked: status('BLOQUEADA'),
  };
}

function summarizeWeek(
  orders: ProductionOrder[],
  from: CalendarDate,
  to: CalendarDate,
): WeekSummary {
  return {
    from,
    to,
    orders: orders.length,
    completed_orders: orders.filter((order) => order.is_completed).length,
    required_qty: orders.reduce((sum, order) => sum + order.required_qty, 0),
    produced_qty: orders.reduce((sum, order) => sum + order.produced_qty, 0),
    balance_qty: orders.reduce((sum, order) => sum + order.balance_qty, 0),
    area_m2: orders.reduce((sum, order) => sum + order.area_m2, 0),
    produced_area_m2: orders.reduce(
      (sum, order) => sum + share(order, order.produced_qty),
      0,
    ),
  };
}

function summarizePlan(
  queue: ProductionOrder[],
  reference_date: CalendarDate,
  capacity_seconds: number,
): PlanSummary {
  const setups = effectiveSetupSeconds(queue);
  const plan = planProduction(
    queue.map((order, index) => ({
      id: order.id.toString(),
      setup_seconds: setups[index],
      piece_seconds: order.piece_seconds,
      balance_qty: order.balance_qty,
      // Dia escolhido pelo PCP, quando houver, como no plano diário.
      due_date: order.planned_date ?? order.due_date,
      fixed: Boolean(order.planned_date),
    })),
    { start_date: reference_date, capacity_seconds },
  );
  const used = plan.days.reduce((sum, day) => sum + day.used_seconds, 0);
  const late = queue.filter(
    (order) =>
      (plan.finish_by_id.get(order.id.toString()) ?? '') > order.due_date,
  );

  return {
    workdays:
      queue.length === 0 ? 0 : Math.round((used / capacity_seconds) * 10) / 10,
    finish_date: queue.length === 0 ? null : (plan.days.at(-1)?.date ?? null),
    late_orders: late.length,
    first_day_seconds: plan.days[0]?.used_seconds ?? 0,
  };
}

/** Painel do PCP: andamento de cada máquina (fila, semana corrente e hoje). */
@Injectable()
export class FetchProductionDashboardUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: FetchProductionDashboardUseCaseRequest,
  ): Promise<FetchProductionDashboardUseCaseResponse> {
    const week = weekOf(request.reference_date);
    const [machines, pending, weekOrders, producedToday] = await Promise.all([
      this.machinesRepository.findMany(),
      this.productionOrdersRepository.findPending(),
      this.productionOrdersRepository.findManyByDueDate(
        week.start,
        week.last_day,
      ),
      this.productionOrdersRepository.sumProducedByMachineBetween(
        request.today.from,
        request.today.to,
      ),
    ]);

    const byMachine = (orders: ProductionOrder[], machine: Machine) =>
      orders.filter((order) => order.machine_id.equals(machine.id));

    const dashboards = machines
      .map((machine): MachineDashboard => {
        const queue = sortByQueuePosition(byMachine(pending, machine));
        const nextDue = queue.reduce<CalendarDate | null>(
          (earliest, order) =>
            earliest === null || order.due_date < earliest
              ? order.due_date
              : earliest,
          null,
        );

        return {
          machine,
          pending: summarizePending(queue, request.reference_date),
          next_order: queue[0] ?? null,
          next_due_date: nextDue,
          week: summarizeWeek(
            byMachine(weekOrders, machine),
            week.start,
            week.end,
          ),
          plan: summarizePlan(
            queue,
            request.reference_date,
            request.daily_capacity_seconds,
          ),
          produced_today: producedToday.get(machine.id.toString()) ?? 0,
        };
      })
      .sort((a, b) => a.machine.name.localeCompare(b.machine.name, 'pt-BR'));

    return right({
      reference_date: request.reference_date,
      machines: dashboards,
    });
  }
}
