import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class EmailAlreadyInUseError extends Error implements UseCaseError {
  constructor() {
    super('Já existe um usuário com este e-mail.');
    this.name = 'EmailAlreadyInUseError';
  }
}
