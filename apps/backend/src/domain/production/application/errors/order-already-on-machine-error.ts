import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class OrderAlreadyOnMachineError extends Error implements UseCaseError {
  constructor() {
    super('A OP já está nessa máquina.');
    this.name = 'OrderAlreadyOnMachineError';
  }
}
