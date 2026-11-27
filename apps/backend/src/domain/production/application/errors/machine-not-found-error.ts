import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class MachineNotFoundError extends Error implements UseCaseError {
  constructor() {
    super('Máquina não encontrada.');
    this.name = 'MachineNotFoundError';
  }
}
