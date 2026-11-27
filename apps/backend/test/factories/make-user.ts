import { faker } from '@faker-js/faker';
import type { UniqueEntityID } from '../../src/core/entities/unique-entity-id.ts';
import { User, type UserProps } from '../../src/domain/auth/enterprise/user.ts';

export function makeUser(
  overrides: Partial<UserProps> = {},
  id?: UniqueEntityID,
) {
  const result = User.create(
    {
      name: faker.person.fullName(),
      email: faker.internet.email(),
      password_hash: `hashed-${faker.internet.password({ length: 12 })}`,
      role: 'PCP',
      ...overrides,
    },
    id,
  );

  if (result.isLeft()) {
    throw result.value;
  }

  return result.value;
}
