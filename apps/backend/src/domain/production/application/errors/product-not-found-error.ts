import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class ProductNotFoundError extends Error implements UseCaseError {
  constructor() {
    super('Produto não encontrado.');
    this.name = 'ProductNotFoundError';
  }
}
