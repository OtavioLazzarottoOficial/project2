import { LotSchedulesRepository } from '../../src/domain/production/application/repositories/lot-schedules-repository.ts';
import type { LotSchedule } from '../../src/domain/production/enterprise/lot-schedule.ts';

export class LotSchedulesRepositoryInMemory implements LotSchedulesRepository {
  items: LotSchedule[] = [];

  async findMany(): Promise<LotSchedule[]> {
    return [...this.items].sort(
      (a, b) =>
        a.line.localeCompare(b.line, 'pt-BR') || a.source_line - b.source_line,
    );
  }

  async replaceLine(line: string, schedules: LotSchedule[]): Promise<void> {
    this.items = [
      ...this.items.filter((item) => item.line !== line),
      ...schedules,
    ];
  }
}
