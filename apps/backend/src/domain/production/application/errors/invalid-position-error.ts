import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class InvalidPositionError extends Error implements UseCaseError {
  constructor() {
    super('A posição deve ser um número inteiro maior ou igual a 1.');
    this.name = 'InvalidPositionError';
  }
}
