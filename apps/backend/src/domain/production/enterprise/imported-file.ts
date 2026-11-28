import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';

export type ImportedFileKind = 'PDF' | 'CSV';

export interface ImportedFileProps {
  name: string;
  kind: ImportedFileKind;
  /** Máquinas encontradas no arquivo (detectadas no PDF ou na coluna do CSV). */
  machines: string[];
  created_at: Date;
}

/**
 * Arquivo importado (Mapa de Sequenciamento em PDF ou CSV). Cada OP guarda o
 * último arquivo que a trouxe; excluir o arquivo apaga essas OPs.
 */
export class ImportedFile extends Entity<ImportedFileProps> {
  get name() {
    return this.props.name;
  }

  get kind() {
    return this.props.kind;
  }

  get machines() {
    return [...this.props.machines];
  }

  get created_at() {
    return new Date(this.props.created_at);
  }

  static create(
    props: Optional<ImportedFileProps, 'created_at'>,
    id?: UniqueEntityID,
  ) {
    return new ImportedFile(
      {
        name: props.name.trim() || 'arquivo sem nome',
        kind: props.kind,
        machines: [...new Set(props.machines)].sort((a, b) =>
          a.localeCompare(b, 'pt-BR'),
        ),
        created_at: new Date(props.created_at ?? new Date()),
      },
      id,
    );
  }
}
