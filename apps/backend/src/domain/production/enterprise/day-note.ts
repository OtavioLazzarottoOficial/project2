import { left, right, type Either } from '../../../core/either.ts';
import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';
import { InvalidDayNoteError } from './errors/invalid-day-note-error.ts';
import {
  isCalendarDate,
  type CalendarDate,
} from './object-values/calendar-date.ts';

export type DayNoteKind = 'FALTA' | 'SOBRA' | 'OBS';

export const DAY_NOTE_KINDS: DayNoteKind[] = ['FALTA', 'SOBRA', 'OBS'];

export interface DayNoteContent {
  kind: DayNoteKind;
  text: string;
  order_ids: string[];
}

export interface DayNoteProps extends DayNoteContent {
  machine_id: UniqueEntityID;
  date: CalendarDate;
  author_id: UniqueEntityID;
  author_name: string;
  created_at: Date;
  updated_at: Date | null;
}

const MAX_TEXT = 2000;

function validateContent(
  content: DayNoteContent,
): Either<InvalidDayNoteError, null> {
  if (!DAY_NOTE_KINDS.includes(content.kind)) {
    return left(new InvalidDayNoteError('Tipo de observação inválido.'));
  }

  if (!content.text.trim()) {
    return left(new InvalidDayNoteError('Escreva a observação.'));
  }

  if (content.text.trim().length > MAX_TEXT) {
    return left(
      new InvalidDayNoteError(
        `A observação pode ter até ${MAX_TEXT} caracteres.`,
      ),
    );
  }

  return right(null);
}

/**
 * Observação do PCP sobre o sequenciamento de um dia numa máquina: o que
 * faltou, o que veio a mais ou outro aviso, com as OPs relacionadas.
 */
export class DayNote extends Entity<DayNoteProps> {
  get machine_id() {
    return this.props.machine_id;
  }

  get date() {
    return this.props.date;
  }

  get kind() {
    return this.props.kind;
  }

  get text() {
    return this.props.text;
  }

  get order_ids() {
    return [...this.props.order_ids];
  }

  get author_id() {
    return this.props.author_id;
  }

  get author_name() {
    return this.props.author_name;
  }

  get created_at() {
    return new Date(this.props.created_at);
  }

  get updated_at() {
    return this.props.updated_at ? new Date(this.props.updated_at) : null;
  }

  update(content: DayNoteContent): Either<InvalidDayNoteError, null> {
    const validation = validateContent(content);

    if (validation.isLeft()) return validation;

    this.props.kind = content.kind;
    this.props.text = content.text.trim();
    this.props.order_ids = [...new Set(content.order_ids)];
    this.props.updated_at = new Date();

    return right(null);
  }

  static create(
    props: Optional<DayNoteProps, 'created_at' | 'updated_at'>,
    id?: UniqueEntityID,
  ): Either<InvalidDayNoteError, DayNote> {
    if (!isCalendarDate(props.date)) {
      return left(new InvalidDayNoteError('Dia inválido (use AAAA-MM-DD).'));
    }

    const validation = validateContent(props);

    if (validation.isLeft()) return left(validation.value);

    return right(
      new DayNote(
        {
          ...props,
          text: props.text.trim(),
          order_ids: [...new Set(props.order_ids)],
          author_name: props.author_name.trim() || 'Usuário',
          created_at: new Date(props.created_at ?? new Date()),
          updated_at: props.updated_at ? new Date(props.updated_at) : null,
        },
        id,
      ),
    );
  }
}
