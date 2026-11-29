import { Inject, Injectable } from '@nestjs/common';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { LotSchedulesRepository } from '../../../../domain/production/application/repositories/lot-schedules-repository.ts';
import {
  LotSchedule,
  SECTORS,
  type SectorTarget,
  type SectorTargets,
} from '../../../../domain/production/enterprise/lot-schedule.ts';
import { isCalendarDate } from '../../../../domain/production/enterprise/object-values/calendar-date.ts';
import type {
  Prisma,
  LotSchedule as PrismaLotSchedule,
} from '../generated/client.ts';
import { PrismaService } from '../prisma.service.ts';

function toSectorTarget(value: unknown): SectorTarget | null {
  if (!value || typeof value !== 'object') return null;

  const { status, date, raw } = value as Record<string, unknown>;
  const validDate =
    typeof date === 'string' && isCalendarDate(date) ? date : null;

  return {
    status:
      status === 'DONE' || (status === 'DATE' && validDate)
        ? status
        : 'UNKNOWN',
    date: status === 'DATE' ? validDate : null,
    raw: typeof raw === 'string' ? raw : '',
  };
}

function toSectors(value: unknown): SectorTargets {
  const sectors: SectorTargets = {};

  if (!value || typeof value !== 'object') return sectors;

  for (const sector of SECTORS) {
    const target = toSectorTarget((value as Record<string, unknown>)[sector]);

    if (target) sectors[sector] = target;
  }

  return sectors;
}

function toDomain(raw: PrismaLotSchedule) {
  return LotSchedule.create(
    {
      line: raw.line,
      lot: raw.lot,
      product: raw.product,
      quantity: raw.quantity,
      sectors: toSectors(raw.sectors),
      source_line: raw.source_line,
      imported_at: raw.imported_at,
    },
    new UniqueEntityID(raw.id),
  );
}

@Injectable()
export class PrismaLotSchedulesRepository implements LotSchedulesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findMany(): Promise<LotSchedule[]> {
    const raws = await this.prisma.lotSchedule.findMany({
      orderBy: [{ line: 'asc' }, { source_line: 'asc' }],
    });

    return raws.map(toDomain);
  }

  async replaceLine(line: string, schedules: LotSchedule[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.lotSchedule.deleteMany({ where: { line } }),
      this.prisma.lotSchedule.createMany({
        data: schedules.map((schedule) => ({
          id: schedule.id.toString(),
          line: schedule.line,
          lot: schedule.lot,
          product: schedule.product,
          quantity: schedule.quantity,
          sectors: schedule.sectors as Prisma.InputJsonObject,
          source_line: schedule.source_line,
          imported_at: schedule.imported_at,
        })),
      }),
    ]);
  }
}
