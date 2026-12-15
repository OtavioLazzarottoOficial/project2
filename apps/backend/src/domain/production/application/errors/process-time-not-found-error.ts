import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class ProcessTimeNotFoundError extends Error implements UseCaseError {
  constructor() {
    super('Tempo não encontrado no banco de tempos.');
    this.name = 'ProcessTimeNotFoundError';
  }
}
