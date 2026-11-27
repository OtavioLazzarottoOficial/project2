import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import type { Machine } from '../../enterprise/machine.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { NotAllowedError } from '../errors/not-allowed-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { canAccessMachine, type Requester } from '../requester.ts';
import { sortByQueuePosition } from './sort-by-queue-position.ts';

export interface FetchMachineQueueUseCaseRequest {
  machine_id: string;
  requester: Requester;
}

export type FetchMachineQueueUseCaseResponse = Either<
  MachineNotFoundError | NotAllowedError,
  { machine: Machine; orders: ProductionOrder[] }
>;

/** RF-007: fila sequenciada das OPs com saldo de uma máquina. */
@Injectable()
export class FetchMachineQueueUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: FetchMachineQueueUseCaseRequest,
  ): Promise<FetchMachineQueueUseCaseResponse> {
    if (!canAccessMachine(request.requester, request.machine_id)) {
      return left(new NotAllowedError());
    }

    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) {
      return left(new MachineNotFoundError());
    }

    const pending = await this.productionOrdersRepository.findPendingByMachine(
      request.machine_id,
    );

    return right({ machine, orders: sortByQueuePosition(pending) });
  }
}
