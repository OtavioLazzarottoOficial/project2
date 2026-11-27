import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export class InvalidPeriodError extends Error implements UseCaseError {
  constructor() {
    super(
      'Período inválido: informe datas válidas, com o início antes ou igual ao fim.',
    );
    this.name = 'InvalidPeriodError';
  }
}
