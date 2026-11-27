import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import type { Machine } from '../../enterprise/machine.ts';
import {
  isCalendarDate,
  type CalendarDate,
} from '../../enterprise/object-values/calendar-date.ts';
import {
  buildSequencingMap,
  type SequencingMap,
} from '../../enterprise/services/build-sequencing-map.ts';
import { InvalidPeriodError } from '../errors/invalid-period-error.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';

export interface FetchSequencingMapUseCaseRequest {
  machine_id: string;
  from: CalendarDate;
  to: CalendarDate;
  /** Data usada para decidir o atraso (RN-008), normalmente hoje. */
  reference_date: CalendarDate;
}

export type FetchSequencingMapUseCaseResponse = Either<
  InvalidPeriodError | MachineNotFoundError,
  { machine: Machine; map: SequencingMap }
>;

/** RF-009: Mapa de Sequenciamento de uma máquina num período de entregas. */
@Injectable()
export class FetchSequencingMapUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: FetchSequencingMapUseCaseRequest,
  ): Promise<FetchSequencingMapUseCaseResponse> {
    const validPeriod =
      isCalendarDate(request.from) &&
      isCalendarDate(request.to) &&
      isCalendarDate(request.reference_date) &&
      request.from <= request.to;

    if (!validPeriod) {
      return left(new InvalidPeriodError());
    }

    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) {
      return left(new MachineNotFoundError());
    }

    const orders =
      await this.productionOrdersRepository.findManyByMachineAndDueDate(
        request.machine_id,
        request.from,
        request.to,
      );

    return right({
      machine,
      map: buildSequencingMap(orders, request.reference_date),
    });
  }
}
