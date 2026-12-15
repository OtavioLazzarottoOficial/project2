import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import type { InvalidProductionQuantityError } from '../../enterprise/errors/invalid-production-quantity-error.ts';
import type { ProductionEntry } from '../../enterprise/production-entry.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { NotAllowedError } from '../errors/not-allowed-error.ts';
import { ProductionOrderNotFoundError } from '../errors/production-order-not-found-error.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { canAccessMachine, type Requester } from '../requester.ts';

export interface CorrectProducedQuantityUseCaseRequest {
  order_id: string;
  /** Novo total realizado da OP (0 até o necessário). */
  produced_qty: number;
  requester: Requester;
}

export type CorrectProducedQuantityUseCaseResponse = Either<
  | ProductionOrderNotFoundError
  | NotAllowedError
  | InvalidProductionQuantityError,
  { order: ProductionOrder; entry: ProductionEntry }
>;

/**
 * Corrige o realizado da OP para um total (pode diminuir). O saldo e o tempo
 * restante (saldo × T. para 1 PC) são recalculados a partir dele.
 */
@Injectable()
export class CorrectProducedQuantityUseCase {
  constructor(
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: CorrectProducedQuantityUseCaseRequest,
  ): Promise<CorrectProducedQuantityUseCaseResponse> {
    const order = await this.productionOrdersRepository.findById(
      request.order_id,
    );

    if (!order) {
      return left(new ProductionOrderNotFoundError());
    }

    if (!canAccessMachine(request.requester, order.machine_id.toString())) {
      return left(new NotAllowedError());
    }

    const result = order.correctProducedQty(
      request.produced_qty,
      new UniqueEntityID(request.requester.user_id),
    );

    if (result.isLeft()) {
      return left(result.value);
    }

    await this.productionOrdersRepository.save(order);

    return right({ order, entry: result.value });
  }
}
