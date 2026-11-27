import { describe, expect, it } from 'vitest';
import { makeProductionOrder } from '../../../../../test/factories/make-production-order.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { effectiveSetupSeconds, sequenceOrders } from './sequence-orders.ts';

describe('sequenceOrders (RN-006)', () => {
  it('coloca a entrega mais antiga primeiro', () => {
    const late = makeProductionOrder({ number: 'B', due_date: '2026-11-12' });
    const later = makeProductionOrder({ number: 'A', due_date: '2026-11-25' });

    expect(sequenceOrders([later, late]).map((o) => o.number)).toEqual([
      'B',
      'A',
    ]);
  });

  it('na mesma data, liberada antes de parcial antes de bloqueada', () => {
    const base = { due_date: '2026-11-24', required_qty: 100 };
    const blocked = makeProductionOrder({
      ...base,
      number: '1',
      previous_activity_qty: 0,
    });
    const partial = makeProductionOrder({
      ...base,
      number: '2',
      previous_activity_qty: 50,
    });
    const released = makeProductionOrder({
      ...base,
      number: '3',
      previous_activity_qty: 100,
    });

    expect(
      sequenceOrders([blocked, partial, released]).map((o) => o.number),
    ).toEqual(['3', '2', '1']);
  });

  it('agrupa OPs do mesmo componente para economizar setup', () => {
    const base = {
      due_date: '2026-11-25',
      schedule_date: '2026-12-01',
      required_qty: 10,
      previous_activity_qty: 10,
    };
    const a1 = makeProductionOrder({
      ...base,
      number: '42046485',
      lot: '1201',
      component: '672861 - Trav. Frontal',
    });
    const b1 = makeProductionOrder({
      ...base,
      number: '42046493',
      lot: '1201',
      component: '672874 - Trav. Central',
    });
    const a2 = makeProductionOrder({
      ...base,
      number: '42046486',
      lot: '1202',
      component: '672861 - Trav. Frontal',
    });
    const b2 = makeProductionOrder({
      ...base,
      number: '42046494',
      lot: '1202',
      component: '672874 - Trav. Central',
    });

    const sequenced = sequenceOrders([a1, b1, a2, b2]);

    expect(sequenced.map((o) => o.number)).toEqual([
      '42046485',
      '42046486',
      '42046493',
      '42046494',
    ]);
    expect(effectiveSetupSeconds(sequenced)).toEqual([
      a1.setup_seconds,
      0,
      b1.setup_seconds,
      0,
    ]);
  });

  it('ignora OPs concluídas', () => {
    const done = makeProductionOrder({ required_qty: 5 });
    const open = makeProductionOrder();

    done.registerProduction(5, new UniqueEntityID());

    expect(sequenceOrders([done, open])).toEqual([open]);
  });
});
