import { Inject, Injectable } from '@nestjs/common';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { ImportedFilesRepository } from '../../../../domain/production/application/repositories/imported-files-repository.ts';
import {
  ImportedFile,
  type ImportedFileKind,
} from '../../../../domain/production/enterprise/imported-file.ts';
import type { ImportedFile as PrismaImportedFile } from '../generated/client.ts';
import { PrismaService } from '../prisma.service.ts';

function toDomain(raw: PrismaImportedFile) {
  return ImportedFile.create(
    {
      name: raw.name,
      kind: raw.kind === 'CSV' ? 'CSV' : ('PDF' satisfies ImportedFileKind),
      machines: raw.machines,
      created_at: raw.created_at,
    },
    new UniqueEntityID(raw.id),
  );
}

@Injectable()
export class PrismaImportedFilesRepository implements ImportedFilesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<ImportedFile | null> {
    const raw = await this.prisma.importedFile.findUnique({ where: { id } });

    return raw ? toDomain(raw) : null;
  }

  async findMany(): Promise<ImportedFile[]> {
    const raws = await this.prisma.importedFile.findMany({
      orderBy: { created_at: 'desc' },
    });

    return raws.map(toDomain);
  }

  async createMany(files: ImportedFile[]): Promise<void> {
    if (files.length === 0) {
      return;
    }

    await this.prisma.importedFile.createMany({
      data: files.map((file) => ({
        id: file.id.toString(),
        name: file.name,
        kind: file.kind,
        machines: file.machines,
        created_at: file.created_at,
      })),
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.importedFile.delete({ where: { id } });
  }
}
