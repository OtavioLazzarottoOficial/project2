import { faker } from '@faker-js/faker';
import type { UniqueEntityID } from '../../src/core/entities/unique-entity-id.ts';
import {
  Machine,
  type MachineProps,
} from '../../src/domain/production/enterprise/machine.ts';

export function makeMachine(
  overrides: Partial<MachineProps> = {},
  id?: UniqueEntityID,
) {
  const result = Machine.create(
    {
      name: `${faker.commerce.productAdjective()} ${faker.string.alphanumeric(6)}`,
      ...overrides,
    },
    id,
  );

  if (result.isLeft()) {
    throw result.value;
  }

  return result.value;
}
