import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class NotAllowedError extends Error implements UseCaseError {
  constructor() {
    super('Você não tem permissão para esta operação.');
    this.name = 'NotAllowedError';
  }
}
