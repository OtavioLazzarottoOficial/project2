import { Injectable } from '@nestjs/common';
import type { LotSchedule } from '../../enterprise/lot-schedule.ts';

@Injectable()
export abstract class LotSchedulesRepository {
  /** Todos os lotes, por linha e ordem do arquivo. */
  abstract findMany(): Promise<LotSchedule[]>;

  /** Substitui todos os lotes da linha pelos informados (tudo ou nada). */
  abstract replaceLine(line: string, schedules: LotSchedule[]): Promise<void>;
}
