import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { sequenceOrders } from '../../enterprise/services/sequence-orders.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';

export interface SequenceMachineOrdersUseCaseRequest {
  machine_id: string;
}

export type SequenceMachineOrdersUseCaseResponse = Either<
  MachineNotFoundError,
  { orders: ProductionOrder[] }
>;

/** RF-005: recalcula a fila da máquina pela regra automática (RN-006/RN-007). */
@Injectable()
export class SequenceMachineOrdersUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: SequenceMachineOrdersUseCaseRequest,
  ): Promise<SequenceMachineOrdersUseCaseResponse> {
    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) {
      return left(new MachineNotFoundError());
    }

    const pending = await this.productionOrdersRepository.findPendingByMachine(
      request.machine_id,
    );
    const orders = sequenceOrders(pending);

    orders.forEach((order, index) => order.placeAt(index + 1));

    await this.productionOrdersRepository.saveMany(orders);

    return right({ orders });
  }
}
