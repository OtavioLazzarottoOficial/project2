import { Inject, Injectable } from '@nestjs/common';
import { ProductionOrdersRepository } from '../../../../domain/production/application/repositories/production-orders-repository.ts';
import type { CalendarDate } from '../../../../domain/production/enterprise/object-values/calendar-date.ts';
import type { ProductionOrder } from '../../../../domain/production/enterprise/production-order.ts';
import { calendarDateToPrisma } from '../mappers/calendar-date-mapper.ts';
import { PrismaProductionOrderMapper } from '../mappers/prisma-production-order-mapper.ts';
import { PrismaService } from '../prisma.service.ts';

@Injectable()
export class PrismaProductionOrdersRepository implements ProductionOrdersRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<ProductionOrder | null> {
    const raw = await this.prisma.productionOrder.findUnique({ where: { id } });

    return raw ? PrismaProductionOrderMapper.toDomain(raw) : null;
  }

  async findManyByNumbers(numbers: string[]): Promise<ProductionOrder[]> {
    const raws = await this.prisma.productionOrder.findMany({
      where: { number: { in: numbers } },
    });

    return raws.map((raw) => PrismaProductionOrderMapper.toDomain(raw));
  }

  async findManyByLots(lots: string[]): Promise<ProductionOrder[]> {
    if (lots.length === 0) return [];

    const raws = await this.prisma.productionOrder.findMany({
      where: { lot: { in: lots } },
    });

    return raws.map((raw) => PrismaProductionOrderMapper.toDomain(raw));
  }

  async findPendingByMachine(machine_id: string): Promise<ProductionOrder[]> {
    const raws = await this.prisma.productionOrder.findMany({
      where: {
        machine_id,
        produced_qty: { lt: this.prisma.productionOrder.fields.required_qty },
      },
    });

    return raws.map((raw) => PrismaProductionOrderMapper.toDomain(raw));
  }

  async findManyByMachineAndDueDate(
    machine_id: string,
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<ProductionOrder[]> {
    const raws = await this.prisma.productionOrder.findMany({
      where: {
        machine_id,
        due_date: {
          gte: calendarDateToPrisma(from),
          lte: calendarDateToPrisma(to),
        },
      },
    });

    return raws.map((raw) => PrismaProductionOrderMapper.toDomain(raw));
  }

  async findManyByDueDate(
    from: CalendarDate,
    to: CalendarDate,
  ): Promise<ProductionOrder[]> {
    const raws = await this.prisma.productionOrder.findMany({
      where: {
        due_date: {
          gte: calendarDateToPrisma(from),
          lte: calendarDateToPrisma(to),
        },
      },
    });

    return raws.map((raw) => PrismaProductionOrderMapper.toDomain(raw));
  }

  async findPending(): Promise<ProductionOrder[]> {
    const raws = await this.prisma.productionOrder.findMany({
      where: {
        produced_qty: { lt: this.prisma.productionOrder.fields.required_qty },
      },
    });

    return raws.map((raw) => PrismaProductionOrderMapper.toDomain(raw));
  }

  async countByLot(): Promise<Map<string, { total: number; pending: number }>> {
    const [all, pending] = await Promise.all([
      this.prisma.productionOrder.groupBy({
        by: ['lot'],
        _count: { _all: true },
      }),
      this.prisma.productionOrder.groupBy({
        by: ['lot'],
        where: {
          produced_qty: { lt: this.prisma.productionOrder.fields.required_qty },
        },
        _count: { _all: true },
      }),
    ]);
    const pendingByLot = new Map(
      pending.map((group) => [group.lot, group._count._all]),
    );

    return new Map(
      all.map((group) => [
        group.lot,
        { total: group._count._all, pending: pendingByLot.get(group.lot) ?? 0 },
      ]),
    );
  }

  async sumProducedByMachineBetween(
    from: Date,
    to: Date,
  ): Promise<Map<string, number>> {
    const entries = await this.prisma.productionEntry.findMany({
      where: { created_at: { gte: from, lt: to } },
      select: { quantity: true, order: { select: { machine_id: true } } },
    });
    const totals = new Map<string, number>();

    for (const entry of entries) {
      const machineId = entry.order.machine_id;

      totals.set(machineId, (totals.get(machineId) ?? 0) + entry.quantity);
    }

    return totals;
  }

  async findManyByImportedFiles(
    file_ids: string[],
  ): Promise<ProductionOrder[]> {
    if (file_ids.length === 0) {
      return [];
    }

    const raws = await this.prisma.productionOrder.findMany({
      where: { imported_file_id: { in: file_ids } },
    });

    return raws.map((raw) => PrismaProductionOrderMapper.toDomain(raw));
  }

  async deleteMany(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    // Os apontamentos são apagados em cascata (onDelete: Cascade).
    await this.prisma.productionOrder.deleteMany({
      where: { id: { in: ids } },
    });
  }

  async save(order: ProductionOrder): Promise<void> {
    const data = PrismaProductionOrderMapper.toPrisma(order);
    const entries = order
      .pullNewEntries()
      .map((entry) => PrismaProductionOrderMapper.entryToPrisma(entry));

    await this.prisma.$transaction([
      this.prisma.productionOrder.upsert({
        where: { id: data.id },
        create: data,
        update: data,
      }),
      this.prisma.productionEntry.createMany({ data: entries }),
    ]);
  }

  async saveMany(orders: ProductionOrder[]): Promise<void> {
    if (orders.length === 0) {
      return;
    }

    await this.prisma.$transaction(
      orders.map((order) => {
        const data = PrismaProductionOrderMapper.toPrisma(order);

        return this.prisma.productionOrder.upsert({
          where: { id: data.id },
          create: data,
          update: data,
        });
      }),
    );
  }
}
