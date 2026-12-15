import { Inject, Injectable } from '@nestjs/common';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { DayNotesRepository } from '../../../../domain/production/application/repositories/day-notes-repository.ts';
import {
  DayNote,
  type DayNoteKind,
} from '../../../../domain/production/enterprise/day-note.ts';
import { InvalidPersistedDataError } from '../../../errors/invalid-persisted-data-error.ts';
import type { DayNote as PrismaDayNote } from '../generated/client.ts';
import {
  calendarDateToDomain,
  calendarDateToPrisma,
} from '../mappers/calendar-date-mapper.ts';
import { PrismaService } from '../prisma.service.ts';

function toDomain(raw: PrismaDayNote) {
  const result = DayNote.create(
    {
      machine_id: new UniqueEntityID(raw.machine_id),
      date: calendarDateToDomain(raw.date),
      kind: raw.kind as DayNoteKind,
      text: raw.text,
      order_ids: raw.order_ids,
      author_id: new UniqueEntityID(raw.author_id),
      author_name: raw.author_name,
      created_at: raw.created_at,
      updated_at: raw.updated_at,
    },
    new UniqueEntityID(raw.id),
  );

  if (result.isLeft()) {
    throw new InvalidPersistedDataError('observação', raw.id, 'conteúdo');
  }

  return result.value;
}

@Injectable()
export class PrismaDayNotesRepository implements DayNotesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findManyByMachine(machine_id: string): Promise<DayNote[]> {
    const raws = await this.prisma.dayNote.findMany({
      where: { machine_id },
      orderBy: [{ date: 'asc' }, { created_at: 'asc' }],
    });

    return raws.map(toDomain);
  }

  async findById(id: string): Promise<DayNote | null> {
    const raw = await this.prisma.dayNote.findUnique({ where: { id } });

    return raw ? toDomain(raw) : null;
  }

  async save(note: DayNote): Promise<void> {
    const data = {
      machine_id: note.machine_id.toString(),
      date: calendarDateToPrisma(note.date),
      kind: note.kind,
      text: note.text,
      order_ids: note.order_ids,
      author_id: note.author_id.toString(),
      author_name: note.author_name,
      updated_at: note.updated_at,
    };

    await this.prisma.dayNote.upsert({
      where: { id: note.id.toString() },
      create: { id: note.id.toString(), created_at: note.created_at, ...data },
      update: data,
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.dayNote.deleteMany({ where: { id } });
  }
}
