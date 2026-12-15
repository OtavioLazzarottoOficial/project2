import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class InvalidPlannedDateError extends Error implements UseCaseError {
  constructor() {
    super('O dia escolhido é inválido (use AAAA-MM-DD).');
    this.name = 'InvalidPlannedDateError';
  }
}
