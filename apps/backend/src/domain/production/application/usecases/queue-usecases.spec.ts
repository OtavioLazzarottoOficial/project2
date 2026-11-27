import { beforeEach, describe, expect, it } from 'vitest';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { makeProductionOrder } from '../../../../../test/factories/make-production-order.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import { InvalidProductionQuantityError } from '../../enterprise/errors/invalid-production-quantity-error.ts';
import type { Machine } from '../../enterprise/machine.ts';
import { InvalidPositionError } from '../errors/invalid-position-error.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { NotAllowedError } from '../errors/not-allowed-error.ts';
import type { Requester } from '../requester.ts';
import { FetchMachineQueueUseCase } from './fetch-machine-queue-usecase.ts';
import { MoveProductionOrderUseCase } from './move-production-order-usecase.ts';
import { RegisterProductionUseCase } from './register-production-usecase.ts';
import { SequenceMachineOrdersUseCase } from './sequence-machine-orders-usecase.ts';

describe('Fila da máquina', () => {
  let machines: MachinesRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;
  let machine: Machine;
  let pcp: Requester;
  let operator: Requester;

  beforeEach(() => {
    machines = new MachinesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    machine = makeMachine();
    machines.items.push(machine);
    pcp = { user_id: 'pcp-1', role: 'PCP', machine_id: null };
    operator = {
      user_id: 'op-1',
      role: 'OPERADOR',
      machine_id: machine.id.toString(),
    };
  });

  function addOrders(count: number) {
    const created = Array.from({ length: count }, (_, index) =>
      makeProductionOrder({
        number: `OP-${index + 1}`,
        machine_id: machine.id,
        sequence: index + 1,
        due_date: `2026-11-${String(20 - index).padStart(2, '0')}`,
      }),
    );

    orders.items.push(...created);

    return created;
  }

  describe('sequenciar (RF-005)', () => {
    it('renumera a fila pela regra automática', async () => {
      addOrders(3);

      const sut = new SequenceMachineOrdersUseCase(machines, orders);
      const result = await sut.execute({ machine_id: machine.id.toString() });

      expect(result.isRight()).toBe(true);

      const queue = [...orders.items].sort((a, b) => a.sequence - b.sequence);

      expect(queue.map((o) => o.number)).toEqual(['OP-3', 'OP-2', 'OP-1']);
    });

    it('retorna erro para máquina inexistente', async () => {
      const sut = new SequenceMachineOrdersUseCase(machines, orders);
      const result = await sut.execute({ machine_id: 'nao-existe' });

      expect(result.value).toBeInstanceOf(MachineNotFoundError);
    });
  });

  describe('mover OP (RF-006)', () => {
    it('CA-005: move a OP da posição 5 para a 1 e desloca as demais', async () => {
      const created = addOrders(5);
      const sut = new MoveProductionOrderUseCase(orders);

      const result = await sut.execute({
        order_id: created[4].id.toString(),
        position: 1,
      });

      expect(result.isRight()).toBe(true);
      expect(created.map((o) => o.sequence)).toEqual([2, 3, 4, 5, 1]);
    });

    it('posição maior que a fila leva a OP para o fim', async () => {
      const created = addOrders(3);
      const sut = new MoveProductionOrderUseCase(orders);

      await sut.execute({ order_id: created[0].id.toString(), position: 99 });

      expect(created.map((o) => o.sequence)).toEqual([3, 1, 2]);
    });

    it('rejeita posição inválida sem alterar a fila', async () => {
      const created = addOrders(2);
      const sut = new MoveProductionOrderUseCase(orders);

      const result = await sut.execute({
        order_id: created[1].id.toString(),
        position: 0,
      });

      expect(result.value).toBeInstanceOf(InvalidPositionError);
      expect(created.map((o) => o.sequence)).toEqual([1, 2]);
    });
  });

  describe('consultar fila (RF-007)', () => {
    it('devolve as OPs pendentes na ordem da fila', async () => {
      addOrders(3);

      const sut = new FetchMachineQueueUseCase(machines, orders);
      const result = await sut.execute({
        machine_id: machine.id.toString(),
        requester: operator,
      });

      expect(result.isRight()).toBe(true);

      if (result.isLeft()) {
        return;
      }

      expect(result.value.orders.map((o) => o.number)).toEqual([
        'OP-1',
        'OP-2',
        'OP-3',
      ]);
    });

    it('impede o operador de ver a fila de outra máquina', async () => {
      const other = makeMachine();

      machines.items.push(other);

      const sut = new FetchMachineQueueUseCase(machines, orders);
      const result = await sut.execute({
        machine_id: other.id.toString(),
        requester: operator,
      });

      expect(result.value).toBeInstanceOf(NotAllowedError);
    });
  });

  describe('apontar produção (RF-008)', () => {
    it('CA-006: apontamentos reduzem o saldo até concluir a OP', async () => {
      const order = makeProductionOrder({
        machine_id: machine.id,
        required_qty: 56,
      });

      orders.items.push(order);

      const sut = new RegisterProductionUseCase(orders);

      await sut.execute({
        order_id: order.id.toString(),
        quantity: 20,
        requester: operator,
      });

      expect(order.produced_qty).toBe(20);
      expect(order.balance_qty).toBe(36);

      await sut.execute({
        order_id: order.id.toString(),
        quantity: 36,
        requester: operator,
      });

      expect(order.is_completed).toBe(true);
      expect(orders.entries.map((e) => e.quantity)).toEqual([20, 36]);
      expect(
        await orders.findPendingByMachine(machine.id.toString()),
      ).toHaveLength(0);
    });

    it('CA-007: rejeita quantidade acima do saldo sem gravar apontamento', async () => {
      const order = makeProductionOrder({
        machine_id: machine.id,
        required_qty: 10,
      });

      orders.items.push(order);

      const sut = new RegisterProductionUseCase(orders);
      const result = await sut.execute({
        order_id: order.id.toString(),
        quantity: 11,
        requester: pcp,
      });

      expect(result.value).toBeInstanceOf(InvalidProductionQuantityError);
      expect(order.produced_qty).toBe(0);
      expect(orders.entries).toHaveLength(0);
    });

    it('CA-007: rejeita apontamento do operador em OP de outra máquina', async () => {
      const order = makeProductionOrder({ required_qty: 10 });

      orders.items.push(order);

      const sut = new RegisterProductionUseCase(orders);
      const result = await sut.execute({
        order_id: order.id.toString(),
        quantity: 1,
        requester: operator,
      });

      expect(result.value).toBeInstanceOf(NotAllowedError);
      expect(order.produced_qty).toBe(0);
    });
  });
});
