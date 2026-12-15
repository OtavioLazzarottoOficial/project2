import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class OrderNumberAlreadyInUseError
  extends Error
  implements UseCaseError
{
  constructor(number: string) {
    super(`Já existe uma OP com o número ${number}.`);
    this.name = 'OrderNumberAlreadyInUseError';
  }
}
