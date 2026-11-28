import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class ImportedFileNotFoundError extends Error implements UseCaseError {
  constructor() {
    super('Arquivo importado não encontrado.');
    this.name = 'ImportedFileNotFoundError';
  }
}
