import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { LotConfirmation } from '../../enterprise/lot-confirmation.ts';
import { LotNotFoundError } from '../errors/lot-not-found-error.ts';
import { LotConfirmationsRepository } from '../repositories/lot-confirmations-repository.ts';
import { LotSchedulesRepository } from '../repositories/lot-schedules-repository.ts';

export interface ConfirmLotUseCaseRequest {
  line: string;
  lot: string;
  /** true = dar ok (joinha); false = tirar o ok. */
  confirmed: boolean;
  user_id: string;
}

export type ConfirmLotUseCaseResponse = Either<
  LotNotFoundError,
  { confirmation: LotConfirmation | null }
>;

/** "Ok" manual do PCP para um lote da conferência (ou desfaz o ok). */
@Injectable()
export class ConfirmLotUseCase {
  constructor(
    private readonly lotSchedulesRepository: LotSchedulesRepository,
    private readonly lotConfirmationsRepository: LotConfirmationsRepository,
  ) {}

  async execute(
    request: ConfirmLotUseCaseRequest,
  ): Promise<ConfirmLotUseCaseResponse> {
    const line = request.line.trim();
    const lot = request.lot.trim();

    if (!request.confirmed) {
      await this.lotConfirmationsRepository.deleteByLot(line, lot);

      return right({ confirmation: null });
    }

    const schedules = await this.lotSchedulesRepository.findMany();

    if (
      !schedules.some(
        (schedule) => schedule.line === line && schedule.lot === lot,
      )
    ) {
      return left(new LotNotFoundError());
    }

    const existing = await this.lotConfirmationsRepository.findByLot(line, lot);

    if (existing) {
      return right({ confirmation: existing });
    }

    const confirmation = LotConfirmation.create({
      line,
      lot,
      confirmed_by: new UniqueEntityID(request.user_id),
    });

    await this.lotConfirmationsRepository.create(confirmation);

    return right({ confirmation });
  }
}
