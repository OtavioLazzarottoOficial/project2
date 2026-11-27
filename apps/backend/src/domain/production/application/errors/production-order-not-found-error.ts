import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class ProductionOrderNotFoundError
  extends Error
  implements UseCaseError
{
  constructor() {
    super('OP não encontrada.');
    this.name = 'ProductionOrderNotFoundError';
  }
}
