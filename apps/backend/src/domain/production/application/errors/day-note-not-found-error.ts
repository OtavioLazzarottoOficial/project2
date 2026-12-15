import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class DayNoteNotFoundError extends Error implements UseCaseError {
  constructor() {
    super('Observação não encontrada.');
    this.name = 'DayNoteNotFoundError';
  }
}
