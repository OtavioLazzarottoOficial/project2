import { ProcessTimesRepository } from '../../src/domain/production/application/repositories/process-times-repository.ts';
import type { ProcessTime } from '../../src/domain/production/enterprise/process-time.ts';

export class ProcessTimesRepositoryInMemory implements ProcessTimesRepository {
  items: ProcessTime[] = [];

  async findMany(): Promise<ProcessTime[]> {
    return [...this.items];
  }

  async findById(id: string): Promise<ProcessTime | null> {
    return this.items.find((item) => item.id.toString() === id) ?? null;
  }

  async findByKey(
    machine_id: string,
    component_code: string,
  ): Promise<ProcessTime | null> {
    return (
      this.items.find(
        (item) =>
          item.machine_id.toString() === machine_id &&
          item.component_code === component_code,
      ) ?? null
    );
  }

  async save(time: ProcessTime): Promise<void> {
    const index = this.items.findIndex((item) => item.equals(time));

    if (index >= 0) this.items[index] = time;
    else this.items.push(time);
  }

  async delete(id: string): Promise<void> {
    this.items = this.items.filter((item) => item.id.toString() !== id);
  }
}
