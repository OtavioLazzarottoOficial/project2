import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class InvalidCredentialsError extends Error implements UseCaseError {
  constructor() {
    super('E-mail ou senha inválidos.');
    this.name = 'InvalidCredentialsError';
  }
}
