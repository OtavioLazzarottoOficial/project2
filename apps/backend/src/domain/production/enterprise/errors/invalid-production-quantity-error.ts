import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class InvalidProductionQuantityError
  extends Error
  implements UseCaseError
{
  constructor(message: string) {
    super(message);
    this.name = 'InvalidProductionQuantityError';
  }
}
