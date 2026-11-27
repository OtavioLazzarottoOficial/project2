import { left, right, type Either } from '../../../core/either.ts';
import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';
import { InvalidUserError } from './errors/invalid-user-error.ts';

export const USER_ROLES = ['PCP', 'OPERADOR'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface UserProps {
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  machine_id: UniqueEntityID | null;
  active: boolean;
  created_at: Date;
  updated_at: Date | null;
}

export interface UserProfileChanges {
  name: string;
  role: UserRole;
  machine_id: UniqueEntityID | null;
  active: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class User extends Entity<UserProps> {
  get name() {
    return this.props.name;
  }

  get email() {
    return this.props.email;
  }

  get password_hash() {
    return this.props.password_hash;
  }

  get role() {
    return this.props.role;
  }

  get machine_id() {
    return this.props.machine_id;
  }

  get active() {
    return this.props.active;
  }

  get created_at() {
    return new Date(this.props.created_at);
  }

  get updated_at() {
    return this.props.updated_at ? new Date(this.props.updated_at) : null;
  }

  isPcp() {
    return this.props.role === 'PCP';
  }

  updateProfile(changes: UserProfileChanges): Either<InvalidUserError, null> {
    const validation = User.validate({ ...this.props, ...changes });

    if (validation.isLeft()) {
      return validation;
    }

    this.props.name = changes.name.trim();
    this.props.role = changes.role;
    this.props.machine_id =
      changes.role === 'OPERADOR' ? changes.machine_id : null;
    this.props.active = changes.active;
    this.touch();

    return right(null);
  }

  changePasswordHash(password_hash: string) {
    this.props.password_hash = password_hash;
    this.touch();
  }

  private touch() {
    this.props.updated_at = new Date();
  }

  static normalizeEmail(email: string) {
    return email.trim().toLowerCase();
  }

  static create(
    props: Optional<
      UserProps,
      'created_at' | 'updated_at' | 'active' | 'machine_id'
    >,
    id?: UniqueEntityID,
  ): Either<InvalidUserError, User> {
    const full: UserProps = {
      ...props,
      name: props.name.trim(),
      email: User.normalizeEmail(props.email),
      machine_id: props.role === 'OPERADOR' ? (props.machine_id ?? null) : null,
      active: props.active ?? true,
      created_at: new Date(props.created_at ?? new Date()),
      updated_at: props.updated_at ? new Date(props.updated_at) : null,
    };

    const validation = User.validate(full);

    if (validation.isLeft()) {
      return left(validation.value);
    }

    return right(new User(full, id));
  }

  private static validate(
    props: Pick<
      UserProps,
      'name' | 'email' | 'role' | 'machine_id' | 'password_hash'
    >,
  ): Either<InvalidUserError, null> {
    if (!props.name.trim()) {
      return left(new InvalidUserError('name', 'O nome é obrigatório.'));
    }

    if (!EMAIL_PATTERN.test(props.email)) {
      return left(new InvalidUserError('email', 'Informe um e-mail válido.'));
    }

    if (!USER_ROLES.includes(props.role)) {
      return left(new InvalidUserError('role', 'Papel inválido.'));
    }

    if (props.role === 'OPERADOR' && !props.machine_id) {
      return left(
        new InvalidUserError(
          'machine_id',
          'O operador precisa estar vinculado a uma máquina.',
        ),
      );
    }

    if (!props.password_hash) {
      return left(new InvalidUserError('password', 'A senha é obrigatória.'));
    }

    return right(null);
  }
}
