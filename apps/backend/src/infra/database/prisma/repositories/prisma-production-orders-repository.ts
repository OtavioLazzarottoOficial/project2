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
