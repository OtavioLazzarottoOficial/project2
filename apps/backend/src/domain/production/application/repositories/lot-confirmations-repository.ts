import { Injectable } from '@nestjs/common';
import type { LotConfirmation } from '../../enterprise/lot-confirmation.ts';

@Injectable()
export abstract class LotConfirmationsRepository {
  abstract findMany(): Promise<LotConfirmation[]>;

  abstract findByLot(
    line: string,
    lot: string,
  ): Promise<LotConfirmation | null>;

  abstract create(confirmation: LotConfirmation): Promise<void>;

  abstract deleteByLot(line: string, lot: string): Promise<void>;
}
