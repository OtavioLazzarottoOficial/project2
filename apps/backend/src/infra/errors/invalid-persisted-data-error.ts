/** Registro do banco que não forma uma entidade válida (dado corrompido). */
export class InvalidPersistedDataError extends Error {
  constructor(entity: string, id: string, reason: string) {
    super(`Registro inválido de ${entity} (${id}): ${reason}`);
    this.name = 'InvalidPersistedDataError';
  }
}
