import { Injectable } from '@nestjs/common';
import type { CalendarDate } from '../../enterprise/object-values/calendar-date.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';

@Injectable()
export abstract class ProductionOrdersRepository {
  abstract findById(id: string): Promise<ProductionOrder | null>;

  abstract findManyByNumbers(numbers: string[]): Promise<ProductionOrder[]>;

  /** OPs dos lotes informados (todas as máquinas, inclui concluídas). */
  abstract findManyByLots(lots: string[]): Promise<ProductionOrder[]>;

  /** OPs com saldo da máquina, em qualquer ordem. */
  abstract findPendingByMachine(machine_id: string): Promise<ProductionOrder[]>;

  abstract findManyByMachineAndDueDate(
    machine_id: string,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<ProductionOrder[]>;

  /** OPs de todas as máquinas com entrega no período (inclui concluídas). */
  abstract findManyByDueDate(
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<ProductionOrder[]>;

  /** OPs com saldo de todas as máquinas, em qualquer ordem. */
  abstract findPending(): Promise<ProductionOrder[]>;

  /** OPs por lote (todas as máquinas): total e quantas ainda têm saldo. */
  abstract countByLot(): Promise<
    Map<string, { total: number; pending: number }>
  >;

  /** Peças apontadas por máquina no intervalo [from, to), chave = machine_id. */
  abstract sumProducedByMachineBetween(
    from: Date,
    to: Date,
  ): Promise<Map<string, number>>;

  /** OPs que pertencem aos arquivos importados informados. */
  abstract findManyByImportedFiles(
    file_ids: string[],
  ): Promise<ProductionOrder[]>;

  /** Exclui as OPs e os apontamentos delas, numa única transação. */
  abstract deleteMany(ids: string[]): Promise<void>;

  /** Grava a OP e os apontamentos novos dela, atomicamente. */
  abstract save(order: ProductionOrder): Promise<void>;

  /** Cria ou atualiza várias OPs numa única transação. */
  abstract saveMany(orders: ProductionOrder[]): Promise<void>;
}
