import { Injectable } from '@nestjs/common';
import { right, type Either } from '../../../../core/either.ts';
import type { LotConfirmation } from '../../enterprise/lot-confirmation.ts';
import type { LotSchedule } from '../../enterprise/lot-schedule.ts';
import { LotConfirmationsRepository } from '../repositories/lot-confirmations-repository.ts';
import { LotSchedulesRepository } from '../repositories/lot-schedules-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';

export interface LotOrdersCount {
  lot: string;
  /** OPs do lote em todas as máquinas (inclui concluídas). */
  total: number;
  /** OPs do lote ainda com saldo. */
  pending: number;
}

export type ListLotSchedulesUseCaseResponse = Either<
  null,
  {
    schedules: LotSchedule[];
    confirmations: LotConfirmation[];
    lot_orders: LotOrdersCount[];
  }
>;

/**
 * Lotes das planilhas de prazos por setor, de todas as linhas, com o "ok" do
 * PCP e quantas OPs de cada lote ainda estão pendentes nas máquinas.
 */
@Injectable()
export class ListLotSchedulesUseCase {
  constructor(
    private readonly lotSchedulesRepository: LotSchedulesRepository,
    private readonly lotConfirmationsRepository: LotConfirmationsRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(): Promise<ListLotSchedulesUseCaseResponse> {
    const [schedules, confirmations, counts] = await Promise.all([
      this.lotSchedulesRepository.findMany(),
      this.lotConfirmationsRepository.findMany(),
      this.productionOrdersRepository.countByLot(),
    ]);
    const lots = new Set(schedules.map((schedule) => schedule.lot));

    return right({
      schedules,
      confirmations,
      lot_orders: [...counts]
        .filter(([lot]) => lots.has(lot))
        .map(([lot, count]) => ({ lot, ...count })),
    });
  }
}
