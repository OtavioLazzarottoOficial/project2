import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class ProductionOrderCompletedError
  extends Error
  implements UseCaseError
{
  constructor() {
    super('A OP já está concluída.');
    this.name = 'ProductionOrderCompletedError';
  }
}
