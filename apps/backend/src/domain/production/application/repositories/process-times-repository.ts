import { Injectable } from '@nestjs/common';
import type { ProcessTime } from '../../enterprise/process-time.ts';

@Injectable()
export abstract class ProcessTimesRepository {
  abstract findMany(): Promise<ProcessTime[]>;

  abstract findById(id: string): Promise<ProcessTime | null>;

  abstract findByKey(
    machine_id: string,
    component_code: string,
  ): Promise<ProcessTime | null>;

  /** Cria ou atualiza. */
  abstract save(time: ProcessTime): Promise<void>;

  abstract delete(id: string): Promise<void>;
}
