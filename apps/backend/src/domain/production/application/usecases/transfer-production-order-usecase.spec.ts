import { beforeEach, describe, expect, it } from 'vitest';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { makeProductionOrder } from '../../../../../test/factories/make-production-order.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import type { Machine } from '../../enterprise/machine.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { OrderAlreadyOnMachineError } from '../errors/order-already-on-machine-error.ts';
import { ProductionOrderCompletedError } from '../errors/production-order-completed-error.ts';
import { TransferProductionOrderUseCase } from './transfer-production-order-usecase.ts';

describe('Mover OP para outra máquina', () => {
  let machines: MachinesRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;
  let artistA: Machine;
  let artistB: Machine;
  let sut: TransferProductionOrderUseCase;

  beforeEach(() => {
    machines = new MachinesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    artistA = makeMachine({ name: 'Artist A' });
    artistB = makeMachine({ name: 'Artist B' });
    machines.items.push(artistA, artistB);
    sut = new TransferProductionOrderUseCase(machines, orders);
  });

  function addQueue(machine: Machine, prefix: string, count: number) {
    const created = Array.from({ length: count }, (_, index) =>
      makeProductionOrder({
        number: `${prefix}-${index + 1}`,
        machine_id: machine.id,
        sequence: index + 1,
      }),
    );

    orders.items.push(...created);

    return created;
  }

  const queueOf = (machine: Machine) =>
    orders.items
      .filter((order) => order.machine_id.equals(machine.id))
      .sort((a, b) => a.sequence - b.sequence)
      .map((order: ProductionOrder) => `${order.number}@${order.sequence}`);

  it('leva a OP para o fim da fila de destino e fecha o buraco na origem', async () => {
    const [, second] = addQueue(artistA, 'A', 3);

    addQueue(artistB, 'B', 2);

    const result = await sut.execute({
      order_id: second.id.toString(),
      machine_id: artistB.id.toString(),
    });

    expect(result.isRight()).toBe(true);
    expect(queueOf(artistA)).toEqual(['A-1@1', 'A-3@2']);
    expect(queueOf(artistB)).toEqual(['B-1@1', 'B-2@2', 'A-2@3']);
    expect(second.original_machine_id?.equals(artistA.id)).toBe(true);
  });

  it('respeita a posição informada na fila de destino', async () => {
    const [first] = addQueue(artistA, 'A', 1);

    addQueue(artistB, 'B', 2);

    await sut.execute({
      order_id: first.id.toString(),
      machine_id: artistB.id.toString(),
      position: 1,
    });

    expect(queueOf(artistB)).toEqual(['A-1@1', 'B-1@2', 'B-2@3']);
  });

  it('voltar para a máquina do ERP desfaz a troca', async () => {
    const [first] = addQueue(artistA, 'A', 1);

    await sut.execute({
      order_id: first.id.toString(),
      machine_id: artistB.id.toString(),
    });
    await sut.execute({
      order_id: first.id.toString(),
      machine_id: artistA.id.toString(),
    });

    expect(first.machine_id.equals(artistA.id)).toBe(true);
    expect(first.original_machine_id).toBeNull();
  });

  it('rejeita a mesma máquina, máquina inexistente e OP concluída', async () => {
    const [first] = addQueue(artistA, 'A', 1);
    const done = makeProductionOrder({
      machine_id: artistA.id,
      required_qty: 10,
      produced_qty: 10,
    });

    orders.items.push(done);

    const same = await sut.execute({
      order_id: first.id.toString(),
      machine_id: artistA.id.toString(),
    });
    const missing = await sut.execute({
      order_id: first.id.toString(),
      machine_id: 'nao-existe',
    });
    const completed = await sut.execute({
      order_id: done.id.toString(),
      machine_id: artistB.id.toString(),
    });

    expect(same.value).toBeInstanceOf(OrderAlreadyOnMachineError);
    expect(missing.value).toBeInstanceOf(MachineNotFoundError);
    expect(completed.value).toBeInstanceOf(ProductionOrderCompletedError);
  });
});
