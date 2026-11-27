import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class MachineNameAlreadyInUseError
  extends Error
  implements UseCaseError
{
  constructor() {
    super('Já existe uma máquina com este nome.');
    this.name = 'MachineNameAlreadyInUseError';
  }
}
