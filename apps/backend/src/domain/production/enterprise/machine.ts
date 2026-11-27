import { left, right, type Either } from '../../../core/either.ts';
import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';
import { InvalidMachineError } from './errors/invalid-machine-error.ts';

export interface MachineProps {
  name: string;
  created_at: Date;
  updated_at: Date | null;
}

/** Centro de trabalho onde as OPs são executadas (ex.: "PO CNC Bacci Jet 798"). */
export class Machine extends Entity<MachineProps> {
  get name() {
    return this.props.name;
  }

  get created_at() {
    return new Date(this.props.created_at);
  }

  get updated_at() {
    return this.props.updated_at ? new Date(this.props.updated_at) : null;
  }

  rename(name: string): Either<InvalidMachineError, null> {
    const normalized = Machine.normalizeName(name);

    if (!normalized) {
      return left(new InvalidMachineError());
    }

    this.props.name = normalized;
    this.props.updated_at = new Date();

    return right(null);
  }

  static normalizeName(name: string) {
    return name.trim().replace(/\s+/g, ' ');
  }

  static create(
    props: Optional<MachineProps, 'created_at' | 'updated_at'>,
    id?: UniqueEntityID,
  ): Either<InvalidMachineError, Machine> {
    const name = Machine.normalizeName(props.name);

    if (!name) {
      return left(new InvalidMachineError());
    }

    return right(
      new Machine(
        {
          name,
          created_at: new Date(props.created_at ?? new Date()),
          updated_at: props.updated_at ? new Date(props.updated_at) : null,
        },
        id,
      ),
    );
  }
}
