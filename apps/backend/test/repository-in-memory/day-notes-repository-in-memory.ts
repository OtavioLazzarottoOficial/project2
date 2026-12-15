import { DayNotesRepository } from '../../src/domain/production/application/repositories/day-notes-repository.ts';
import type { DayNote } from '../../src/domain/production/enterprise/day-note.ts';

export class DayNotesRepositoryInMemory implements DayNotesRepository {
  items: DayNote[] = [];

  async findManyByMachine(machine_id: string): Promise<DayNote[]> {
    return this.items
      .filter((item) => item.machine_id.toString() === machine_id)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.created_at.getTime() - b.created_at.getTime(),
      );
  }

  async findById(id: string): Promise<DayNote | null> {
    return this.items.find((item) => item.id.toString() === id) ?? null;
  }

  async save(note: DayNote): Promise<void> {
    const index = this.items.findIndex((item) => item.equals(note));

    if (index >= 0) this.items[index] = note;
    else this.items.push(note);
  }

  async delete(id: string): Promise<void> {
    this.items = this.items.filter((item) => item.id.toString() !== id);
  }
}
