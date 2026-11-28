import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export interface ImportRowError {
  /** Linha do arquivo (1 = cabeçalho). */
  line: number;
  /** Onde está a OP quando não há linha de arquivo (ex.: "mapa.pdf, pág. 2, OP 123"). */
  source?: string;
  field: string;
  message: string;
}

/** RN-003: qualquer linha inválida rejeita a importação inteira. */
export class ImportValidationError extends Error implements UseCaseError {
  constructor(public readonly errors: ImportRowError[]) {
    super(
      `A importação foi rejeitada: ${errors.length} erro(s) encontrado(s).`,
    );
    this.name = 'ImportValidationError';
  }
}
