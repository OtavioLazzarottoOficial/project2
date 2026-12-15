import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class ProductCodeAlreadyInUseError
  extends Error
  implements UseCaseError
{
  constructor() {
    super('Já existe um produto com este código.');
    this.name = 'ProductCodeAlreadyInUseError';
  }
}
