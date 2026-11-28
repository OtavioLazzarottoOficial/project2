import { beforeEach, describe, expect, it } from 'vitest';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import {
  makeDimensions,
  makeProductionOrder,
} from '../../../../../test/factories/make-production-order.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import type { Machine } from '../../enterprise/machine.ts';
import { ProductionEntry } from '../../enterprise/production-entry.ts';
import { FetchProductionDashboardUseCase } from './fetch-production-dashboard-usecase.ts';

// Sexta-feira 27/11/2026: semana de 23/11 (segunda) a 27/11 (sexta).
const today = {
  from: new Date('2026-11-27T03:00:00Z'),
  to: new Date('2026-11-28T03:00:00Z'),
};

describe('Painel de produção', () => {
  let machines: MachinesRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;
  let cnc: Machine;
  let artist: Machine;
  let sut: FetchProductionDashboardUseCase;

  beforeEach(() => {
    machines = new MachinesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    cnc = makeMachine({ name: 'PO CNC Bacci Jet 798' });
    artist = makeMachine({ name: 'PO CNC Bacci Artist' });
    machines.items.push(cnc, artist);
    sut = new FetchProductionDashboardUseCase(machines, orders);
  });

  function order(overrides: Parameters<typeof makeProductionOrder>[0]) {
    const created = makeProductionOrder({
      machine_id: cnc.id,
      dimensions: makeDimensions('1000 x 100 x 19 mm'), // 0,1 m² por peça
      required_qty: 100,
      previous_activity_qty: 100,
      setup_seconds: 600,
      piece_seconds: 10,
      // Componente diferente por OP: todas têm setup na fila.
      component: `${overrides?.number ?? '0'}00 - Componente`,
      ...overrides,
    });

    orders.items.push(created);

    return created;
  }

  it('resume fila, semana corrente e apontamentos de hoje por máquina', async () => {
    const late = order({
      number: '1',
      due_date: '2026-11-20',
      sequence: 2,
      produced_qty: 40,
    });
    order({
      number: '2',
      due_date: '2026-11-24',
      sequence: 1,
      previous_activity_qty: 0,
    });
    order({ number: '3', due_date: '2026-11-26', produced_qty: 100 }); // concluída na semana
    order({
      number: '4',
      due_date: '2026-12-02',
      sequence: 3,
      previous_activity_qty: 50,
    });

    orders.entries.push(
      ProductionEntry.create({
        order_id: late.id,
        user_id: new UniqueEntityID(),
        quantity: 15,
        created_at: new Date('2026-11-27T12:00:00Z'),
      }),
      ProductionEntry.create({
        order_id: late.id,
        user_id: new UniqueEntityID(),
        quantity: 25,
        created_at: new Date('2026-11-26T12:00:00Z'), // ontem
      }),
    );

    // Capacidade pequena (2.000 s/dia) para a fila ocupar vários dias.
    const result = await sut.execute({
      reference_date: '2026-11-27',
      today,
      daily_capacity_seconds: 2000,
    });

    expect(result.isRight()).toBe(true);

    if (result.isLeft()) return;

    // Ordenado por nome: Artist antes de Jet 798.
    expect(result.value.machines.map((item) => item.machine.name)).toEqual([
      'PO CNC Bacci Artist',
      'PO CNC Bacci Jet 798',
    ]);

    const [empty, jet] = result.value.machines;

    expect(empty).toMatchObject({
      pending: { orders: 0, balance_qty: 0, area_m2: 0 },
      next_order: null,
      next_due_date: null,
      produced_today: 0,
    });

    expect(jet.pending).toEqual({
      orders: 3,
      balance_qty: 60 + 100 + 100,
      area_m2: expect.closeTo(26, 6), // 6 + 10 + 10 m²
      production_seconds: 2600,
      setup_seconds: 1800,
      // OPs 1 (20/11) e 2 (24/11) estão atrasadas em 27/11.
      late_orders: 2,
      late_balance_qty: 160,
      released: 1,
      partial: 1,
      blocked: 1,
    });
    expect(jet.next_order?.number).toBe('2');
    expect(jet.next_due_date).toBe('2026-11-20');
    expect(jet.produced_today).toBe(15);
    expect(jet.week).toEqual({
      from: '2026-11-23',
      to: '2026-11-27',
      orders: 2,
      completed_orders: 1,
      required_qty: 200,
      produced_qty: 100,
      balance_qty: 100,
      area_m2: expect.closeTo(20, 6),
      produced_area_m2: expect.closeTo(10, 6),
    });

    // Fila: OP 2 (600 + 1.000 s), OP 1 (600 + 600 s), OP 4 (600 + 1.000 s).
    // Sex 27/11: OP 2 (1.600 s); o setup da OP 1 não cabe nos 400 s restantes.
    // Seg 30/11: OP 1 (1.200 s) + início da OP 4. Ter 01/12: fim da OP 4.
    expect(jet.plan).toEqual({
      workdays: 2.2,
      finish_date: '2026-12-01',
      late_orders: 2, // OPs 1 e 2 terminam depois da entrega
      first_day_seconds: 1600,
    });
    expect(empty.plan).toEqual({
      workdays: 0,
      finish_date: null,
      late_orders: 0,
      first_day_seconds: 0,
    });
  });
});
