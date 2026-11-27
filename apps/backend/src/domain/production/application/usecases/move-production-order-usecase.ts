import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { InvalidPositionError } from '../errors/invalid-position-error.ts';
import { ProductionOrderCompletedError } from '../errors/production-order-completed-error.ts';
import { ProductionOrderNotFoundError } from '../errors/production-order-not-found-error.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { sortByQueuePosition } from './sort-by-queue-position.ts';

export interface MoveProductionOrderUseCaseRequest {
  order_id: string;
  /** Nova posição na fila (1 = primeira). Valores acima do tamanho vão para o fim. */
  position: number;
}

export type MoveProductionOrderUseCaseResponse = Either<
  | InvalidPositionError
  | ProductionOrderNotFoundError
  | ProductionOrderCompletedError,
  { orders: ProductionOrder[] }
>;

/** RF-006: reordenação manual da fila (RN-007). */
@Injectable()
export class MoveProductionOrderUseCase {
  constructor(
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: MoveProductionOrderUseCaseRequest,
  ): Promise<MoveProductionOrderUseCaseResponse> {
    if (!Number.isSafeInteger(request.position) || request.position < 1) {
      return left(new InvalidPositionError());
    }

    const order = await this.productionOrdersRepository.findById(
      request.order_id,
    );

    if (!order) {
      return left(new ProductionOrderNotFoundError());
    }

    if (order.is_completed) {
      return left(new ProductionOrderCompletedError());
    }

    const pending = await this.productionOrdersRepository.findPendingByMachine(
      order.machine_id.toString(),
    );
    const queue = sortByQueuePosition(pending).filter(
      (item) => !item.equals(order),
    );
    const index = Math.min(request.position, queue.length + 1) - 1;

    queue.splice(index, 0, order);
    queue.forEach((item, position) => item.placeAt(position + 1));

    await this.productionOrdersRepository.saveMany(queue);

    return right({ orders: queue });
  }
}
