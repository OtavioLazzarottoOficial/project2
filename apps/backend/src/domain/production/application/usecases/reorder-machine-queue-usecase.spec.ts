import { beforeEach, describe, expect, it } from 'vitest';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { makeProductionOrder } from '../../../../../test/factories/make-production-order.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import type { Machine } from '../../enterprise/machine.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { InvalidQueueOrderError } from '../errors/invalid-queue-order-error.ts';
import { ReorderMachineQueueUseCase } from './reorder-machine-queue-usecase.ts';

describe('Sequência digitada pelo PCP', () => {
  let machines: MachinesRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;
  let machine: Machine;
  let created: ProductionOrder[];
  let sut: ReorderMachineQueueUseCase;

  beforeEach(() => {
    machines = new MachinesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    machine = makeMachine();
    machines.items.push(machine);
    created = ['A', 'B', 'C', 'D', 'E'].map((number, index) =>
      makeProductionOrder({
        number,
        machine_id: machine.id,
        sequence: index + 1,
      }),
    );
    orders.items.push(...created);
    sut = new ReorderMachineQueueUseCase(machines, orders);
  });

  const queue = () =>
    [...orders.items]
      .sort((a, b) => a.sequence - b.sequence)
      .map((order) => order.number);
  const id = (number: string) =>
    created.find((order) => order.number === number)!.id.toString();

  it('troca as OPs do grupo entre si sem mover as demais', async () => {
    // Dia com B, C e E: o PCP quer E, B, C.
    const result = await sut.execute({
      machine_id: machine.id.toString(),
      order_ids: [id('E'), id('B'), id('C')],
    });

    expect(result.isRight()).toBe(true);
    expect(queue()).toEqual(['A', 'E', 'B', 'D', 'C']);
  });

  it('leva a primeira OP do dia para o fim e fixa as indicadas no dia', async () => {
    await sut.execute({
      machine_id: machine.id.toString(),
      order_ids: [id('B'), id('C'), id('A')],
      pin: { date: '2026-12-02', order_ids: [id('C')] },
    });

    expect(queue()).toEqual(['B', 'C', 'A', 'D', 'E']);
    expect(created[2].planned_date).toBe('2026-12-02');
    expect(created[0].planned_date).toBeNull();
  });

  it('rejeita OP repetida ou de fora da fila', async () => {
    const repeated = await sut.execute({
      machine_id: machine.id.toString(),
      order_ids: [id('A'), id('A')],
    });
    const outside = await sut.execute({
      machine_id: machine.id.toString(),
      order_ids: [id('A'), 'outra'],
    });

    expect(repeated.value).toBeInstanceOf(InvalidQueueOrderError);
    expect(outside.value).toBeInstanceOf(InvalidQueueOrderError);
    expect(queue()).toEqual(['A', 'B', 'C', 'D', 'E']);
  });
});
