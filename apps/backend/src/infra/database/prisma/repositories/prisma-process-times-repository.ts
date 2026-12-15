import { Inject, Injectable } from '@nestjs/common';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { ProcessTimesRepository } from '../../../../domain/production/application/repositories/process-times-repository.ts';
import {
  ProcessTime,
  type ProcessTimeSource,
} from '../../../../domain/production/enterprise/process-time.ts';
import { InvalidPersistedDataError } from '../../../errors/invalid-persisted-data-error.ts';
import type { ProcessTime as PrismaProcessTime } from '../generated/client.ts';
import { PrismaService } from '../prisma.service.ts';

function toDomain(raw: PrismaProcessTime) {
  const result = ProcessTime.create(
    {
      machine_id: new UniqueEntityID(raw.machine_id),
      component_code: raw.component_code,
      component: raw.component,
      setup_seconds: raw.setup_seconds,
      cycle_seconds: raw.cycle_seconds,
      pieces_per_cycle: raw.pieces_per_cycle,
      source: (raw.source === 'CRONOMETRADO'
        ? 'CRONOMETRADO'
        : 'MANUAL') as ProcessTimeSource,
      notes: raw.notes,
      updated_by: new UniqueEntityID(raw.updated_by),
      created_at: raw.created_at,
      updated_at: raw.updated_at,
    },
    new UniqueEntityID(raw.id),
  );

  if (result.isLeft()) {
    throw new InvalidPersistedDataError('tempo', raw.id, 'tempos');
  }

  return result.value;
}

@Injectable()
export class PrismaProcessTimesRepository implements ProcessTimesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findMany(): Promise<ProcessTime[]> {
    const raws = await this.prisma.processTime.findMany({
      orderBy: [{ machine_id: 'asc' }, { component_code: 'asc' }],
    });

    return raws.map(toDomain);
  }

  async findById(id: string): Promise<ProcessTime | null> {
    const raw = await this.prisma.processTime.findUnique({ where: { id } });

    return raw ? toDomain(raw) : null;
  }

  async findByKey(
    machine_id: string,
    component_code: string,
  ): Promise<ProcessTime | null> {
    const raw = await this.prisma.processTime.findUnique({
      where: { machine_id_component_code: { machine_id, component_code } },
    });

    return raw ? toDomain(raw) : null;
  }

  async save(time: ProcessTime): Promise<void> {
    const data = {
      machine_id: time.machine_id.toString(),
      component_code: time.component_code,
      component: time.component,
      setup_seconds: time.setup_seconds,
      cycle_seconds: time.cycle_seconds,
      pieces_per_cycle: time.pieces_per_cycle,
      source: time.source,
      notes: time.notes,
      updated_by: time.updated_by.toString(),
      updated_at: time.updated_at,
    };

    await this.prisma.processTime.upsert({
      where: { id: time.id.toString() },
      create: { id: time.id.toString(), created_at: time.created_at, ...data },
      update: data,
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.processTime.deleteMany({ where: { id } });
  }
}
