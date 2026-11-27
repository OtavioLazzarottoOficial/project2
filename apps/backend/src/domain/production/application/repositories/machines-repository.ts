import { Injectable } from '@nestjs/common';
import type { Machine } from '../../enterprise/machine.ts';

@Injectable()
export abstract class MachinesRepository {
  abstract findById(id: string): Promise<Machine | null>;

  abstract findByName(name: string): Promise<Machine | null>;

  abstract findMany(): Promise<Machine[]>;

  abstract create(machine: Machine): Promise<void>;

  abstract save(machine: Machine): Promise<void>;
}
