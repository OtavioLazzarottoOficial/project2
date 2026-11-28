import { Injectable } from '@nestjs/common';
import type { ImportedFile } from '../../enterprise/imported-file.ts';

@Injectable()
export abstract class ImportedFilesRepository {
  abstract findById(id: string): Promise<ImportedFile | null>;

  /** Mais recentes primeiro. */
  abstract findMany(): Promise<ImportedFile[]>;

  abstract createMany(files: ImportedFile[]): Promise<void>;

  abstract delete(id: string): Promise<void>;
}
