import { beforeEach, describe, expect, it } from 'vitest';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { makeUser } from '../../../../../test/factories/make-user.ts';
import { DayNotesRepositoryInMemory } from '../../../../../test/repository-in-memory/day-notes-repository-in-memory.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { UsersRepositoryInMemory } from '../../../../../test/repository-in-memory/users-repository-in-memory.ts';
import { InvalidDayNoteError } from '../../enterprise/errors/invalid-day-note-error.ts';
import type { Machine } from '../../enterprise/machine.ts';
import { NotAllowedError } from '../errors/not-allowed-error.ts';
import type { Requester } from '../requester.ts';
import {
  CreateDayNoteUseCase,
  DeleteDayNoteUseCase,
  ListDayNotesUseCase,
  UpdateDayNoteUseCase,
} from './day-notes-usecases.ts';

describe('Observações do dia', () => {
  let machines: MachinesRepositoryInMemory;
  let notes: DayNotesRepositoryInMemory;
  let users: UsersRepositoryInMemory;
  let machine: Machine;
  let pcp: Requester;

  beforeEach(() => {
    machines = new MachinesRepositoryInMemory();
    notes = new DayNotesRepositoryInMemory();
    users = new UsersRepositoryInMemory();
    machine = makeMachine();
    machines.items.push(machine);

    const user = makeUser({ name: 'Otávio PCP', role: 'PCP' });

    users.items.push(user);
    pcp = { user_id: user.id.toString(), role: 'PCP', machine_id: null };
  });

  it('cria, lista por dia, corrige e apaga a observação', async () => {
    const create = new CreateDayNoteUseCase(machines, notes, users);
    const created = await create.execute({
      machine_id: machine.id.toString(),
      date: '2026-12-10',
      kind: 'FALTA',
      text: '  Faltou a peça 734224 do lote 1144  ',
      order_ids: ['op-1', 'op-1', 'op-2'],
      requester: pcp,
    });

    expect(created.isRight()).toBe(true);

    const list = await new ListDayNotesUseCase(machines, notes).execute({
      machine_id: machine.id.toString(),
      requester: pcp,
    });

    expect(
      list.isRight() &&
        list.value.notes.map((n) => [
          n.date,
          n.kind,
          n.text,
          n.order_ids,
          n.author_name,
        ]),
    ).toEqual([
      [
        '2026-12-10',
        'FALTA',
        'Faltou a peça 734224 do lote 1144',
        ['op-1', 'op-2'],
        'Otávio PCP',
      ],
    ]);

    const id = notes.items[0].id.toString();

    await new UpdateDayNoteUseCase(notes).execute({
      id,
      kind: 'SOBRA',
      text: 'Veio material a mais',
      order_ids: [],
      requester: pcp,
    });
    expect(notes.items[0]).toMatchObject({
      kind: 'SOBRA',
      text: 'Veio material a mais',
    });

    await new DeleteDayNoteUseCase(notes).execute({ id, requester: pcp });
    expect(notes.items).toHaveLength(0);
  });

  it('recusa texto vazio e operador de outra máquina', async () => {
    const create = new CreateDayNoteUseCase(machines, notes, users);
    const empty = await create.execute({
      machine_id: machine.id.toString(),
      date: '2026-12-10',
      kind: 'OBS',
      text: '   ',
      order_ids: [],
      requester: pcp,
    });
    const operator = await create.execute({
      machine_id: machine.id.toString(),
      date: '2026-12-10',
      kind: 'OBS',
      text: 'Teste',
      order_ids: [],
      requester: { user_id: 'op', role: 'OPERADOR', machine_id: 'outra' },
    });

    expect(empty.value).toBeInstanceOf(InvalidDayNoteError);
    expect(operator.value).toBeInstanceOf(NotAllowedError);
  });
});
