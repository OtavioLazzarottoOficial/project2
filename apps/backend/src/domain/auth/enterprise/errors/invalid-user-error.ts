import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class InvalidUserError extends Error implements UseCaseError {
  constructor(
    public readonly field:
      'name' | 'email' | 'role' | 'machine_id' | 'password',
    message: string,
  ) {
    super(message);
    this.name = 'InvalidUserError';
  }
}
