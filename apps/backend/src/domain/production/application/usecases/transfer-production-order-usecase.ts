import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { InvalidPositionError } from '../errors/invalid-position-error.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { OrderAlreadyOnMachineError } from '../errors/order-already-on-machine-error.ts';
import { ProductionOrderCompletedError } from '../errors/production-order-completed-error.ts';
import { ProductionOrderNotFoundError } from '../errors/production-order-not-found-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { sortByQueuePosition } from './sort-by-queue-position.ts';

export interface TransferProductionOrderUseCaseRequest {
  order_id: string;
  machine_id: string;
  /** Posição na fila de destino (1 = primeira). Sem valor: fim da fila. */
  position?: number;
}

export type TransferProductionOrderUseCaseResponse = Either<
  | InvalidPositionError
  | MachineNotFoundError
  | OrderAlreadyOnMachineError
  | ProductionOrderNotFoundError
  | ProductionOrderCompletedError,
  { order: ProductionOrder }
>;

/**
 * Ajuste manual do PCP: move a OP para a fila de outra máquina. As duas
 * filas são renumeradas sem buracos. A troca sobrevive à reimportação.
 */
@Injectable()
export class TransferProductionOrderUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: TransferProductionOrderUseCaseRequest,
  ): Promise<TransferProductionOrderUseCaseResponse> {
    if (
      request.position !== undefined &&
      (!Number.isSafeInteger(request.position) || request.position < 1)
    ) {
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

    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) {
      return left(new MachineNotFoundError());
    }

    if (machine.id.equals(order.machine_id)) {
      return left(new OrderAlreadyOnMachineError());
    }

    const source = sortByQueuePosition(
      await this.productionOrdersRepository.findPendingByMachine(
        order.machine_id.toString(),
      ),
    ).filter((item) => !item.equals(order));
    const target = sortByQueuePosition(
      await this.productionOrdersRepository.findPendingByMachine(
        machine.id.toString(),
      ),
    );

    order.transferTo(machine.id);

    const index =
      Math.min(request.position ?? target.length + 1, target.length + 1) - 1;

    target.splice(index, 0, order);
    source.forEach((item, position) => item.placeAt(position + 1));
    target.forEach((item, position) => item.placeAt(position + 1));

    await this.productionOrdersRepository.saveMany([...source, ...target]);

    return right({ order });
  }
}
