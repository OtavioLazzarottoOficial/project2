import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class UserNotFoundError extends Error implements UseCaseError {
  constructor() {
    super('Usuário não encontrado.');
    this.name = 'UserNotFoundError';
  }
}
