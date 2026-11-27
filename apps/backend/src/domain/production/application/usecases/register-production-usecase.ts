import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import type { InvalidProductionQuantityError } from '../../enterprise/errors/invalid-production-quantity-error.ts';
import type { ProductionEntry } from '../../enterprise/production-entry.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { NotAllowedError } from '../errors/not-allowed-error.ts';
import { ProductionOrderCompletedError } from '../errors/production-order-completed-error.ts';
import { ProductionOrderNotFoundError } from '../errors/production-order-not-found-error.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { canAccessMachine, type Requester } from '../requester.ts';

export interface RegisterProductionUseCaseRequest {
  order_id: string;
  quantity: number;
  requester: Requester;
}

export type RegisterProductionUseCaseResponse = Either<
  | ProductionOrderNotFoundError
  | NotAllowedError
  | ProductionOrderCompletedError
  | InvalidProductionQuantityError,
  { order: ProductionOrder; entry: ProductionEntry }
>;

/** RF-008: apontamento de quantidade produzida (RN-011). */
@Injectable()
export class RegisterProductionUseCase {
  constructor(
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: RegisterProductionUseCaseRequest,
  ): Promise<RegisterProductionUseCaseResponse> {
    const order = await this.productionOrdersRepository.findById(
      request.order_id,
    );

    if (!order) {
      return left(new ProductionOrderNotFoundError());
    }

    if (!canAccessMachine(request.requester, order.machine_id.toString())) {
      return left(new NotAllowedError());
    }

    if (order.is_completed) {
      return left(new ProductionOrderCompletedError());
    }

    const entryResult = order.registerProduction(
      request.quantity,
      new UniqueEntityID(request.requester.user_id),
    );

    if (entryResult.isLeft()) {
      return left(entryResult.value);
    }

    await this.productionOrdersRepository.save(order);

    return right({ order, entry: entryResult.value });
  }
}
