import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class InvalidQueueOrderError extends Error implements UseCaseError {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidQueueOrderError';
  }
}
