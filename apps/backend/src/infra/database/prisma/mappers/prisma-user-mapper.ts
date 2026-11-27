import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { User } from '../../../../domain/auth/enterprise/user.ts';
import { InvalidPersistedDataError } from '../../../errors/invalid-persisted-data-error.ts';
import type { User as PrismaUser } from '../generated/client.ts';

export class PrismaUserMapper {
  static toDomain(raw: PrismaUser): User {
    const result = User.create(
      {
        name: raw.name,
        email: raw.email,
        password_hash: raw.password_hash,
        role: raw.role,
        machine_id: raw.machine_id ? new UniqueEntityID(raw.machine_id) : null,
        active: raw.active,
        created_at: raw.created_at,
        updated_at: raw.updated_at,
      },
      new UniqueEntityID(raw.id),
    );

    if (result.isLeft()) {
      throw new InvalidPersistedDataError(
        'usuário',
        raw.id,
        result.value.field,
      );
    }

    return result.value;
  }

  static toPrisma(user: User): PrismaUser {
    return {
      id: user.id.toString(),
      name: user.name,
      email: user.email,
      password_hash: user.password_hash,
      role: user.role,
      machine_id: user.machine_id?.toString() ?? null,
      active: user.active,
      created_at: user.created_at,
      updated_at: user.updated_at,
    };
  }
}
