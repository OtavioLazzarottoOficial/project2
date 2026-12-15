import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import {
  isCalendarDate,
  type CalendarDate,
} from '../../enterprise/object-values/calendar-date.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { InvalidPlannedDateError } from '../errors/invalid-planned-date-error.ts';
import { ProductionOrderCompletedError } from '../errors/production-order-completed-error.ts';
import { ProductionOrderNotFoundError } from '../errors/production-order-not-found-error.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';

export interface PlannedDayItem {
  order_id: string;
  /** Dia em que a OP será feita; null volta ao automático (pela entrega). */
  planned_date: CalendarDate | null;
  /** true = manda para o card "Para reorganizar" (ignora `planned_date`). */
  on_hold?: boolean;
}

export interface PlanProductionOrdersDaysUseCaseRequest {
  items: PlannedDayItem[];
}

export type PlanProductionOrdersDaysUseCaseResponse = Either<
  | InvalidPlannedDateError
  | ProductionOrderNotFoundError
  | ProductionOrderCompletedError,
  { orders: ProductionOrder[] }
>;

/**
 * Ajuste manual do PCP: escolhe o dia de uma ou várias OPs (ex.: levar os
 * atrasados para os dias da semana). Tudo ou nada.
 */
@Injectable()
export class PlanProductionOrdersDaysUseCase {
  constructor(
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: PlanProductionOrdersDaysUseCaseRequest,
  ): Promise<PlanProductionOrdersDaysUseCaseResponse> {
    if (
      request.items.some(
        (item) =>
          item.planned_date !== null && !isCalendarDate(item.planned_date),
      )
    ) {
      return left(new InvalidPlannedDateError());
    }

    const orders: ProductionOrder[] = [];

    for (const item of request.items) {
      const order = await this.productionOrdersRepository.findById(
        item.order_id,
      );

      if (!order) {
        return left(new ProductionOrderNotFoundError());
      }

      if (order.is_completed) {
        return left(new ProductionOrderCompletedError());
      }

      if (item.on_hold) {
        order.putOnHold();
      } else {
        order.planFor(item.planned_date);
      }
      orders.push(order);
    }

    await this.productionOrdersRepository.saveMany(orders);

    return right({ orders });
  }
}
