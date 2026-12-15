import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import {
  isCalendarDate,
  type CalendarDate,
} from '../../enterprise/object-values/calendar-date.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { InvalidPlannedDateError } from '../errors/invalid-planned-date-error.ts';
import { InvalidQueueOrderError } from '../errors/invalid-queue-order-error.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { sortByQueuePosition } from './sort-by-queue-position.ts';

export interface ManualSequenceItem {
  order_id: string;
  /** Dia digitado; null = automático (pela entrega). */
  planned_date: CalendarDate | null;
}

export interface ManualSequenceUseCaseRequest {
  machine_id: string;
  /** OPs na ordem digitada pelo PCP. As que faltarem vão para o fim, na ordem atual. */
  items: ManualSequenceItem[];
}

export type ManualSequenceUseCaseResponse = Either<
  MachineNotFoundError | InvalidQueueOrderError | InvalidPlannedDateError,
  { orders: ProductionOrder[] }
>;

/**
 * Sequenciamento digitado na mão: a fila inteira da máquina na ordem informada
 * e o dia de cada OP (ou automático). Tudo numa gravação só.
 */
@Injectable()
export class ManualSequenceUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: ManualSequenceUseCaseRequest,
  ): Promise<ManualSequenceUseCaseResponse> {
    const ids = request.items.map((item) => item.order_id);

    if (new Set(ids).size !== ids.length) {
      return left(new InvalidQueueOrderError('Há OP repetida na sequência.'));
    }

    if (
      request.items.some(
        (item) =>
          item.planned_date !== null && !isCalendarDate(item.planned_date),
      )
    ) {
      return left(new InvalidPlannedDateError());
    }

    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) return left(new MachineNotFoundError());

    const queue = sortByQueuePosition(
      await this.productionOrdersRepository.findPendingByMachine(
        machine.id.toString(),
      ),
    );
    const byId = new Map(queue.map((order) => [order.id.toString(), order]));

    if (ids.some((id) => !byId.has(id))) {
      return left(
        new InvalidQueueOrderError(
          'Alguma OP não está na fila desta máquina (concluída ou movida). Atualize a tela.',
        ),
      );
    }

    const listed = new Set(ids);
    const ordered = [
      ...ids.map((id) => byId.get(id) as ProductionOrder),
      ...queue.filter((order) => !listed.has(order.id.toString())),
    ];

    ordered.forEach((order, index) => order.placeAt(index + 1));

    for (const item of request.items) {
      byId.get(item.order_id)?.planFor(item.planned_date);
    }

    await this.productionOrdersRepository.saveMany(ordered);

    return right({ orders: ordered });
  }
}
