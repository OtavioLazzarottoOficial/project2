import { Injectable } from '@nestjs/common';
import { right, type Either } from '../../../../core/either.ts';
import type { LotSchedule } from '../../enterprise/lot-schedule.ts';
import { LotSchedulesRepository } from '../repositories/lot-schedules-repository.ts';

export type ListLotSchedulesUseCaseResponse = Either<
  null,
  { schedules: LotSchedule[] }
>;

/** Lotes das planilhas de prazos por setor, de todas as linhas. */
@Injectable()
export class ListLotSchedulesUseCase {
  constructor(
    private readonly lotSchedulesRepository: LotSchedulesRepository,
  ) {}

  async execute(): Promise<ListLotSchedulesUseCaseResponse> {
    return right({ schedules: await this.lotSchedulesRepository.findMany() });
  }
}
