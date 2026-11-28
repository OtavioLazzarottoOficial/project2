import { ImportedFilesRepository } from '../../src/domain/production/application/repositories/imported-files-repository.ts';
import type { ImportedFile } from '../../src/domain/production/enterprise/imported-file.ts';

export class ImportedFilesRepositoryInMemory implements ImportedFilesRepository {
  items: ImportedFile[] = [];

  async findById(id: string): Promise<ImportedFile | null> {
    return this.items.find((item) => item.id.toString() === id) ?? null;
  }

  async findMany(): Promise<ImportedFile[]> {
    return [...this.items].sort(
      (a, b) => b.created_at.getTime() - a.created_at.getTime(),
    );
  }

  async createMany(files: ImportedFile[]): Promise<void> {
    this.items.push(...files);
  }

  async delete(id: string): Promise<void> {
    this.items = this.items.filter((item) => item.id.toString() !== id);
  }
}
