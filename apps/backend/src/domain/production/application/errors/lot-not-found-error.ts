import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class LotNotFoundError extends Error implements UseCaseError {
  constructor() {
    super('Lote não encontrado na planilha desta linha.');
    this.name = 'LotNotFoundError';
  }
}
