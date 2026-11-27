import { Injectable } from '@nestjs/common';
import type { CalendarDate } from '../../enterprise/object-values/calendar-date.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';

@Injectable()
export abstract class ProductionOrdersRepository {
  abstract findById(id: string): Promise<ProductionOrder | null>;

  abstract findManyByNumbers(numbers: string[]): Promise<ProductionOrder[]>;

  /** OPs com saldo da máquina, em qualquer ordem. */
  abstract findPendingByMachine(machine_id: string): Promise<ProductionOrder[]>;

  abstract findManyByMachineAndDueDate(
    machine_id: string,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<ProductionOrder[]>;

  /** Grava a OP e os apontamentos novos dela, atomicamente. */
  abstract save(order: ProductionOrder): Promise<void>;

  /** Cria ou atualiza várias OPs numa única transação. */
  abstract saveMany(orders: ProductionOrder[]): Promise<void>;
}
