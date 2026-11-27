import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { Machine } from '../../../../domain/production/enterprise/machine.ts';
import { InvalidPersistedDataError } from '../../../errors/invalid-persisted-data-error.ts';
import type { Machine as PrismaMachine } from '../generated/client.ts';

export class PrismaMachineMapper {
  static toDomain(raw: PrismaMachine): Machine {
    const result = Machine.create(
      {
        name: raw.name,
        created_at: raw.created_at,
        updated_at: raw.updated_at,
      },
      new UniqueEntityID(raw.id),
    );

    if (result.isLeft()) {
      throw new InvalidPersistedDataError('máquina', raw.id, 'nome vazio');
    }

    return result.value;
  }

  static toPrisma(machine: Machine): PrismaMachine {
    return {
      id: machine.id.toString(),
      name: machine.name,
      created_at: machine.created_at,
      updated_at: machine.updated_at,
    };
  }
}
