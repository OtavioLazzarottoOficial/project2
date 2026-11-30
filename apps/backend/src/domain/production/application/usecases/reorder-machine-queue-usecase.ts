import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import {
  isCalendarDate,
  type CalendarDate,
} from '../../enterprise/object-values/calendar-date.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { InvalidQueueOrderError } from '../errors/invalid-queue-order-error.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { sortByQueuePosition } from './sort-by-queue-position.ts';

export interface ReorderMachineQueueUseCaseRequest {
  machine_id: string;
  /** OPs (ex.: as de um dia) na nova ordem desejada. */
  order_ids: string[];
  /**
   * Fixa estas OPs (subconjunto de `order_ids`) no dia informado, para que a
   * ordem valha mesmo quando a entrega delas é outro dia.
   */
  pin?: { date: CalendarDate; order_ids: string[] };
}

export type ReorderMachineQueueUseCaseResponse = Either<
  MachineNotFoundError | InvalidQueueOrderError,
  { orders: ProductionOrder[] }
>;

/**
 * Sequência digitada pelo PCP para um grupo de OPs (as de um dia): elas
 * trocam de lugar entre si, ocupando as mesmas posições da fila que já
 * tinham. As demais OPs da máquina não se movem.
 */
@Injectable()
export class ReorderMachineQueueUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: ReorderMachineQueueUseCaseRequest,
  ): Promise<ReorderMachineQueueUseCaseResponse> {
    const ids = request.order_ids;

    if (ids.length === 0 || new Set(ids).size !== ids.length) {
      return left(
        new InvalidQueueOrderError('Informe as OPs sem repetir nenhuma.'),
      );
    }

    const pin = request.pin;

    if (
      pin &&
      (!isCalendarDate(pin.date) ||
        pin.order_ids.some((id) => !ids.includes(id)))
    ) {
      return left(
        new InvalidQueueOrderError('O dia ou as OPs a fixar são inválidos.'),
      );
    }

    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) {
      return left(new MachineNotFoundError());
    }

    const queue = sortByQueuePosition(
      await this.productionOrdersRepository.findPendingByMachine(
        machine.id.toString(),
      ),
    );
    const indexById = new Map(
      queue.map((order, index) => [order.id.toString(), index]),
    );

    if (ids.some((id) => !indexById.has(id))) {
      return left(
        new InvalidQueueOrderError(
          'Alguma OP não está na fila desta máquina (concluída ou movida). Atualize a tela.',
        ),
      );
    }

    const slots = ids
      .map((id) => indexById.get(id) as number)
      .sort((a, b) => a - b);
    const chosen = ids.map((id) => queue[indexById.get(id) as number]);
    const reordered = [...queue];

    slots.forEach((slot, index) => {
      reordered[slot] = chosen[index];
    });
    reordered.forEach((order, index) => order.placeAt(index + 1));

    if (pin) {
      const pinned = new Set(pin.order_ids);

      for (const order of chosen) {
        if (pinned.has(order.id.toString())) order.planFor(pin.date);
      }
    }

    await this.productionOrdersRepository.saveMany(reordered);

    return right({ orders: reordered });
  }
}
