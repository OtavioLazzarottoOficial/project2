import { Inject, Injectable } from '@nestjs/common';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { LotConfirmationsRepository } from '../../../../domain/production/application/repositories/lot-confirmations-repository.ts';
import { LotConfirmation } from '../../../../domain/production/enterprise/lot-confirmation.ts';
import type { LotConfirmation as PrismaLotConfirmation } from '../generated/client.ts';
import { PrismaService } from '../prisma.service.ts';

function toDomain(raw: PrismaLotConfirmation) {
  return LotConfirmation.create(
    {
      line: raw.line,
      lot: raw.lot,
      confirmed_by: new UniqueEntityID(raw.confirmed_by),
      confirmed_at: raw.confirmed_at,
    },
    new UniqueEntityID(raw.id),
  );
}

@Injectable()
export class PrismaLotConfirmationsRepository implements LotConfirmationsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findMany(): Promise<LotConfirmation[]> {
    const raws = await this.prisma.lotConfirmation.findMany();

    return raws.map(toDomain);
  }

  async findByLot(line: string, lot: string): Promise<LotConfirmation | null> {
    const raw = await this.prisma.lotConfirmation.findUnique({
      where: { line_lot: { line, lot } },
    });

    return raw ? toDomain(raw) : null;
  }

  async create(confirmation: LotConfirmation): Promise<void> {
    await this.prisma.lotConfirmation.upsert({
      where: { line_lot: { line: confirmation.line, lot: confirmation.lot } },
      create: {
        id: confirmation.id.toString(),
        line: confirmation.line,
        lot: confirmation.lot,
        confirmed_by: confirmation.confirmed_by.toString(),
        confirmed_at: confirmation.confirmed_at,
      },
      update: {},
    });
  }

  async deleteByLot(line: string, lot: string): Promise<void> {
    await this.prisma.lotConfirmation.deleteMany({ where: { line, lot } });
  }
}
