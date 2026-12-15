import { ProductionOrdersRepository } from '../../src/domain/production/application/repositories/production-orders-repository.ts';
import type { ProductionEntry } from '../../src/domain/production/enterprise/production-entry.ts';
import type { ProductionOrder } from '../../src/domain/production/enterprise/production-order.ts';

export class ProductionOrdersRepositoryInMemory implements ProductionOrdersRepository {
  items: ProductionOrder[] = [];
  entries: ProductionEntry[] = [];

  async findById(id: string): Promise<ProductionOrder | null> {
    return this.items.find((item) => item.id.toString() === id) ?? null;
  }

  async findManyByNumbers(numbers: string[]): Promise<ProductionOrder[]> {
    return this.items.filter((item) => numbers.includes(item.number));
  }

  async findManyByLots(lots: string[]): Promise<ProductionOrder[]> {
    return this.items.filter((item) => lots.includes(item.lot));
  }

  async countByLot(): Promise<Map<string, { total: number; pending: number }>> {
    const counts = new Map<string, { total: number; pending: number }>();

    for (const item of this.items) {
      const current = counts.get(item.lot) ?? { total: 0, pending: 0 };

      counts.set(item.lot, {
        total: current.total + 1,
        pending: current.pending + (item.is_completed ? 0 : 1),
      });
    }

    return counts;
  }

  async findPendingByMachine(machine_id: string): Promise<ProductionOrder[]> {
    return this.items.filter(
      (item) => item.machine_id.toString() === machine_id && !item.is_completed,
    );
  }

  async findManyByMachineAndDueDate(
    machine_id: string,
    from: string,
    to: string,
  ): Promise<ProductionOrder[]> {
    return this.items.filter(
      (item) =>
        item.machine_id.toString() === machine_id &&
        item.due_date >= from &&
        item.due_date <= to,
    );
  }

  async findManyByDueDate(
    from: string,
    to: string,
  ): Promise<ProductionOrder[]> {
    return this.items.filter(
      (item) => item.due_date >= from && item.due_date <= to,
    );
  }

  async findPending(): Promise<ProductionOrder[]> {
    return this.items.filter((item) => !item.is_completed);
  }

  async sumProducedByMachineBetween(
    from: Date,
    to: Date,
  ): Promise<Map<string, number>> {
    const totals = new Map<string, number>();

    for (const entry of this.entries) {
      if (entry.created_at < from || entry.created_at >= to) {
        continue;
      }

      const order = this.items.find((item) => item.id.equals(entry.order_id));

      if (!order) {
        continue;
      }

      const machineId = order.machine_id.toString();

      totals.set(machineId, (totals.get(machineId) ?? 0) + entry.quantity);
    }

    return totals;
  }

  async findManyByImportedFiles(
    file_ids: string[],
  ): Promise<ProductionOrder[]> {
    return this.items.filter(
      (item) =>
        item.imported_file_id !== null &&
        file_ids.includes(item.imported_file_id.toString()),
    );
  }

  async deleteMany(ids: string[]): Promise<void> {
    this.items = this.items.filter((item) => !ids.includes(item.id.toString()));
    this.entries = this.entries.filter(
      (entry) => !ids.includes(entry.order_id.toString()),
    );
  }

  async save(order: ProductionOrder): Promise<void> {
    this.upsert(order);
    this.entries.push(...order.pullNewEntries());
  }

  async saveMany(orders: ProductionOrder[]): Promise<void> {
    orders.forEach((order) => this.upsert(order));
  }

  private upsert(order: ProductionOrder) {
    const index = this.items.findIndex((item) => item.equals(order));

    if (index === -1) {
      this.items.push(order);

      return;
    }

    this.items[index] = order;
  }
}
