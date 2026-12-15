import { beforeEach, describe, expect, it } from 'vitest';
import {
  makeDimensions,
  makeProductionOrder,
} from '../../../../../test/factories/make-production-order.ts';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { InvalidProductionOrderError } from '../../enterprise/errors/invalid-production-order-error.ts';
import type { Machine } from '../../enterprise/machine.ts';
import { NotAllowedError } from '../errors/not-allowed-error.ts';
import { OrderNumberAlreadyInUseError } from '../errors/order-number-already-in-use-error.ts';
import {
  CreateProductionOrderUseCase,
  DeleteManualProductionOrderUseCase,
} from './create-production-order-usecase.ts';
import { ManualSequenceUseCase } from './manual-sequence-usecase.ts';

describe('Sequenciamento manual', () => {
  let machines: MachinesRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;
  let machine: Machine;

  beforeEach(() => {
    machines = new MachinesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    machine = makeMachine();
    machines.items.push(machine);
  });

  const input = {
    number: '90000001',
    product: '8190 - Espelho',
    lot: '1144',
    component: '734224 - Montante',
    dimensions: '1880 x 60 x 29 mm',
    gauge: null,
    informed_area_m2: null,
    schedule_date: '2026-12-01',
    due_date: '2026-12-04',
    required_qty: 50,
    previous_activity_qty: 50,
    pieces_per_cycle: 1,
    setup_seconds: 600,
    piece_seconds: 20,
  };

  it('cadastra a OP digitada no fim da fila e recusa número repetido', async () => {
    orders.items.push(
      makeProductionOrder({ machine_id: machine.id, sequence: 3 }),
    );

    const sut = new CreateProductionOrderUseCase(machines, orders);
    const result = await sut.execute({
      ...input,
      machine_id: machine.id.toString(),
    });

    expect(result.isRight()).toBe(true);
    expect(result.isRight() && result.value.order.sequence).toBe(4);
    expect(result.isRight() && result.value.order.imported_file_id).toBeNull();

    const repeated = await sut.execute({
      ...input,
      machine_id: machine.id.toString(),
    });

    expect(repeated.value).toBeInstanceOf(OrderNumberAlreadyInUseError);
  });

  it('recusa dimensões inválidas', async () => {
    const sut = new CreateProductionOrderUseCase(machines, orders);
    const result = await sut.execute({
      ...input,
      dimensions: 'grande',
      machine_id: machine.id.toString(),
    });

    expect(result.value).toBeInstanceOf(InvalidProductionOrderError);
  });

  it('exclui só OP digitada e sem apontamento', async () => {
    const manual = makeProductionOrder({ machine_id: machine.id });
    const imported = makeProductionOrder({
      machine_id: machine.id,
      imported_file_id: new UniqueEntityID(),
    });

    orders.items.push(manual, imported);

    const sut = new DeleteManualProductionOrderUseCase(orders);

    expect((await sut.execute(imported.id.toString())).value).toBeInstanceOf(
      NotAllowedError,
    );
    expect((await sut.execute(manual.id.toString())).isRight()).toBe(true);
    expect(orders.items).toEqual([imported]);
  });

  it('grava a fila na ordem digitada com o dia de cada OP', async () => {
    const created = ['A', 'B', 'C', 'D'].map((number, index) =>
      makeProductionOrder({
        number,
        machine_id: machine.id,
        sequence: index + 1,
        dimensions: makeDimensions(),
      }),
    );

    orders.items.push(...created);
    created[0].planFor('2026-12-10');

    const sut = new ManualSequenceUseCase(machines, orders);
    const id = (n: string) =>
      created.find((o) => o.number === n)!.id.toString();
    const result = await sut.execute({
      machine_id: machine.id.toString(),
      items: [
        { order_id: id('C'), planned_date: '2026-12-08' },
        { order_id: id('A'), planned_date: null },
        { order_id: id('B'), planned_date: '2026-12-09' },
      ],
    });

    expect(result.isRight()).toBe(true);
    expect(
      [...orders.items]
        .sort((a, b) => a.sequence - b.sequence)
        .map((o) => o.number),
    ).toEqual(['C', 'A', 'B', 'D']);
    expect(created[2].planned_date).toBe('2026-12-08');
    expect(created[0].planned_date).toBeNull();
    expect(created[1].planned_date).toBe('2026-12-09');
  });
});
