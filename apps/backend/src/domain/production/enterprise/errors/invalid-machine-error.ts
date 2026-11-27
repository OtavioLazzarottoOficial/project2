import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class InvalidMachineError extends Error implements UseCaseError {
  constructor() {
    super('O nome da máquina é obrigatório.');
    this.name = 'InvalidMachineError';
  }
}
