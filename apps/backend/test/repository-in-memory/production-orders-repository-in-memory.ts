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
