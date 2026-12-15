import { LotConfirmationsRepository } from '../../src/domain/production/application/repositories/lot-confirmations-repository.ts';
import type { LotConfirmation } from '../../src/domain/production/enterprise/lot-confirmation.ts';

export class LotConfirmationsRepositoryInMemory implements LotConfirmationsRepository {
  items: LotConfirmation[] = [];

  async findMany(): Promise<LotConfirmation[]> {
    return [...this.items];
  }

  async findByLot(line: string, lot: string): Promise<LotConfirmation | null> {
    return (
      this.items.find((item) => item.line === line && item.lot === lot) ?? null
    );
  }

  async create(confirmation: LotConfirmation): Promise<void> {
    if (!(await this.findByLot(confirmation.line, confirmation.lot))) {
      this.items.push(confirmation);
    }
  }

  async deleteByLot(line: string, lot: string): Promise<void> {
    this.items = this.items.filter(
      (item) => !(item.line === line && item.lot === lot),
    );
  }
}
