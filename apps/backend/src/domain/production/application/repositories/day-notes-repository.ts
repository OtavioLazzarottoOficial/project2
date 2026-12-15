import { Injectable } from '@nestjs/common';
import type { DayNote } from '../../enterprise/day-note.ts';

@Injectable()
export abstract class DayNotesRepository {
  /** Observações da máquina, por dia e ordem de criação. */
  abstract findManyByMachine(machine_id: string): Promise<DayNote[]>;

  abstract findById(id: string): Promise<DayNote | null>;

  /** Cria ou atualiza. */
  abstract save(note: DayNote): Promise<void>;

  abstract delete(id: string): Promise<void>;
}
