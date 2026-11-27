import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class InvalidDimensionsError extends Error implements UseCaseError {
  constructor() {
    super(
      'Dimensões inválidas. Use o formato "C x L x E mm", com valores positivos.',
    );
    this.name = 'InvalidDimensionsError';
  }
}
