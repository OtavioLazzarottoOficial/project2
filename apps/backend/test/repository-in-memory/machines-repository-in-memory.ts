import { MachinesRepository } from '../../src/domain/production/application/repositories/machines-repository.ts';
import type { Machine } from '../../src/domain/production/enterprise/machine.ts';

export class MachinesRepositoryInMemory implements MachinesRepository {
  items: Machine[] = [];

  async findById(id: string): Promise<Machine | null> {
    return this.items.find((item) => item.id.toString() === id) ?? null;
  }

  async findByName(name: string): Promise<Machine | null> {
    const normalized = name.trim().toLowerCase();

    return (
      this.items.find((item) => item.name.toLowerCase() === normalized) ?? null
    );
  }

  async findMany(): Promise<Machine[]> {
    return [...this.items].sort((a, b) => a.name.localeCompare(b.name));
  }

  async create(machine: Machine): Promise<void> {
    this.items.push(machine);
  }

  async save(machine: Machine): Promise<void> {
    const index = this.items.findIndex((item) => item.equals(machine));

    this.items[index] = machine;
  }
}
