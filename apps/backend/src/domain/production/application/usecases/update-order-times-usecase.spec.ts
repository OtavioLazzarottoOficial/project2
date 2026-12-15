import { beforeEach, describe, expect, it } from 'vitest';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { makeProductionOrder } from '../../../../../test/factories/make-production-order.ts';
import { ProcessTimesRepositoryInMemory } from '../../../../../test/repository-in-memory/process-times-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import { InvalidProcessTimeError } from '../../enterprise/errors/invalid-process-time-error.ts';
import type { Machine } from '../../enterprise/machine.ts';
import { UpdateOrderTimesUseCase } from './update-order-times-usecase.ts';

describe('Editar tempos da OP', () => {
  let orders: ProductionOrdersRepositoryInMemory;
  let times: ProcessTimesRepositoryInMemory;
  let machine: Machine;
  let sut: UpdateOrderTimesUseCase;

  beforeEach(() => {
    orders = new ProductionOrdersRepositoryInMemory();
    times = new ProcessTimesRepositoryInMemory();
    machine = makeMachine();
    sut = new UpdateOrderTimesUseCase(orders, times);
  });

  const base = {
    setup_seconds: 600,
    cycle_seconds: 30,
    pieces_per_cycle: 2,
    source: 'CRONOMETRADO' as const,
    notes: 'Cronometrado em 30/11',
    user_id: 'pcp-1',
  };

  it('recalcula o tempo por peça (ciclo ÷ peças), aplica ao mesmo componente e grava no banco', async () => {
    const order = makeProductionOrder({
      machine_id: machine.id,
      component: '734224 - Montante',
      required_qty: 100,
    });
    const same = makeProductionOrder({
      machine_id: machine.id,
      component: '734224 - Montante',
    });
    const other = makeProductionOrder({
      machine_id: machine.id,
      component: '999999 - Outro',
      piece_seconds: 5,
    });

    orders.items.push(order, same, other);

    const result = await sut.execute({
      ...base,
      order_id: order.id.toString(),
      apply_to_same_component: true,
      save_to_library: true,
    });

    expect(result.isRight()).toBe(true);
    expect(order.piece_seconds).toBe(15);
    expect(order.setup_seconds).toBe(600);
    expect(order.pieces_per_cycle).toBe(2);
    expect(order.production_seconds).toBe(1500);
    expect(order.times_overridden).toBe(true);
    expect(same.piece_seconds).toBe(15);
    expect(other.piece_seconds).toBe(5);
    expect(times.items).toHaveLength(1);
    expect(times.items[0]).toMatchObject({
      component_code: '734224',
      cycle_seconds: 30,
      pieces_per_cycle: 2,
      source: 'CRONOMETRADO',
    });

    // Segunda edição atualiza o mesmo registro do banco.
    await sut.execute({
      ...base,
      cycle_seconds: 24,
      order_id: order.id.toString(),
      apply_to_same_component: false,
      save_to_library: true,
    });

    expect(times.items).toHaveLength(1);
    expect(times.items[0].piece_seconds).toBe(12);
  });

  it('rejeita ciclo zero ou peças por ciclo inválidas', async () => {
    const order = makeProductionOrder({ machine_id: machine.id });

    orders.items.push(order);

    const result = await sut.execute({
      ...base,
      cycle_seconds: 0,
      order_id: order.id.toString(),
      apply_to_same_component: false,
      save_to_library: false,
    });

    expect(result.value).toBeInstanceOf(InvalidProcessTimeError);
  });
});
