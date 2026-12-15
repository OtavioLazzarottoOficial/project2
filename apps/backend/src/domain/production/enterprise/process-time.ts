import { left, right, type Either } from '../../../core/either.ts';
import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';
import { InvalidProcessTimeError } from './errors/invalid-process-time-error.ts';

export type ProcessTimeSource = 'MANUAL' | 'CRONOMETRADO';

/** Tempos medidos ou digitados pelo PCP. */
export interface ProcessTimeValues {
  setup_seconds: number;
  /** Tempo de um ciclo da máquina. */
  cycle_seconds: number;
  /** Peças que saem em cada ciclo. */
  pieces_per_cycle: number;
}

export interface ProcessTimeProps extends ProcessTimeValues {
  machine_id: UniqueEntityID;
  component_code: string;
  component: string;
  source: ProcessTimeSource;
  notes: string | null;
  updated_by: UniqueEntityID;
  created_at: Date;
  updated_at: Date | null;
}

/** Valida setup, ciclo e peças por ciclo (usado também ao editar a OP). */
export function validateProcessTimes(
  values: ProcessTimeValues,
): Either<InvalidProcessTimeError, null> {
  if (!Number.isFinite(values.setup_seconds) || values.setup_seconds < 0) {
    return left(new InvalidProcessTimeError('O tempo de setup é inválido.'));
  }

  if (!Number.isFinite(values.cycle_seconds) || values.cycle_seconds <= 0) {
    return left(
      new InvalidProcessTimeError('O tempo de ciclo deve ser maior que zero.'),
    );
  }

  if (
    !Number.isSafeInteger(values.pieces_per_cycle) ||
    values.pieces_per_cycle < 1
  ) {
    return left(
      new InvalidProcessTimeError(
        'Peças por ciclo deve ser um número inteiro maior ou igual a 1.',
      ),
    );
  }

  return right(null);
}

/**
 * Banco de tempos do PCP: setup e ciclo de um componente numa máquina, para
 * ter tempos mais certos que os do ERP (ex.: cronometrados na máquina).
 */
export class ProcessTime extends Entity<ProcessTimeProps> {
  get machine_id() {
    return this.props.machine_id;
  }

  get component_code() {
    return this.props.component_code;
  }

  get component() {
    return this.props.component;
  }

  get setup_seconds() {
    return this.props.setup_seconds;
  }

  get cycle_seconds() {
    return this.props.cycle_seconds;
  }

  get pieces_per_cycle() {
    return this.props.pieces_per_cycle;
  }

  /** Tempo por peça = ciclo ÷ peças por ciclo. */
  get piece_seconds() {
    return this.props.cycle_seconds / this.props.pieces_per_cycle;
  }

  get source() {
    return this.props.source;
  }

  get notes() {
    return this.props.notes;
  }

  get updated_by() {
    return this.props.updated_by;
  }

  get created_at() {
    return new Date(this.props.created_at);
  }

  get updated_at() {
    return this.props.updated_at ? new Date(this.props.updated_at) : null;
  }

  update(
    values: ProcessTimeValues & {
      source: ProcessTimeSource;
      notes: string | null;
      updated_by: UniqueEntityID;
    },
  ): Either<InvalidProcessTimeError, null> {
    const validation = validateProcessTimes(values);

    if (validation.isLeft()) return validation;

    this.props.setup_seconds = values.setup_seconds;
    this.props.cycle_seconds = values.cycle_seconds;
    this.props.pieces_per_cycle = values.pieces_per_cycle;
    this.props.source = values.source;
    this.props.notes = values.notes?.trim() || null;
    this.props.updated_by = values.updated_by;
    this.props.updated_at = new Date();

    return right(null);
  }

  static create(
    props: Optional<ProcessTimeProps, 'created_at' | 'updated_at' | 'notes'>,
    id?: UniqueEntityID,
  ): Either<InvalidProcessTimeError, ProcessTime> {
    const validation = validateProcessTimes(props);

    if (validation.isLeft()) return left(validation.value);

    if (!props.component_code.trim()) {
      return left(
        new InvalidProcessTimeError('O código do componente é obrigatório.'),
      );
    }

    return right(
      new ProcessTime(
        {
          ...props,
          component_code: props.component_code.trim(),
          component: props.component.trim(),
          notes: props.notes?.trim() || null,
          created_at: new Date(props.created_at ?? new Date()),
          updated_at: props.updated_at ? new Date(props.updated_at) : null,
        },
        id,
      ),
    );
  }
}
