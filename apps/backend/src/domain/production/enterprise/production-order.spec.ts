import { describe, expect, it } from 'vitest';
import {
  makeDimensions,
  makeProductionOrder,
} from '../../../../test/factories/make-production-order.ts';
import { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import { InvalidProductionOrderError } from './errors/invalid-production-order-error.ts';
import { InvalidProductionQuantityError } from './errors/invalid-production-quantity-error.ts';
import { ProductionOrder } from './production-order.ts';

describe('ProductionOrder', () => {
  it('calcula m², saldo, volume e tempo como no mapa do ERP (OP 42045571)', () => {
    const order = makeProductionOrder({
      component: '734224 - Montante Lat. Espelho Palm Groove',
      dimensions: makeDimensions('1880 x 60 x 29 mm'),
      required_qty: 56,
      piece_seconds: 60,
      setup_seconds: 600,
    });

    expect(order.component_code).toBe('734224');
    expect(order.area_m2).toBeCloseTo(6.32, 2);
    expect(order.balance_qty).toBe(56);
    expect(order.production_seconds).toBe(56 * 60);
    expect(order.volumeM3(56)).toBeCloseTo(0.183, 3);
  });

  it('não usa PC/Ciclo no tempo de produção (48 × 00:00:30 = 00:24:00)', () => {
    const order = makeProductionOrder({
      required_qty: 48,
      pieces_per_cycle: 2,
      piece_seconds: 30,
    });

    expect(order.production_seconds).toBe(24 * 60);
  });

  it('marca atraso quando a entrega é anterior à data de referência e há saldo', () => {
    const order = makeProductionOrder({
      due_date: '2026-11-16',
      required_qty: 10,
    });

    expect(order.isLate('2026-11-19')).toBe(true);
    expect(order.isLate('2026-11-16')).toBe(false);

    order.registerProduction(10, new UniqueEntityID());

    expect(order.isLate('2026-11-19')).toBe(false);
  });

  it.each([
    { previous: 60, expected: 'LIBERADA' },
    { previous: 20, expected: 'PARCIAL' },
    { previous: 0, expected: 'BLOQUEADA' },
  ] as const)(
    'status da atividade anterior com $previous peças e saldo 60 = $expected',
    ({ previous, expected }) => {
      const order = makeProductionOrder({
        required_qty: 60,
        previous_activity_qty: previous,
      });

      expect(order.previous_activity_status).toBe(expected);
    },
  );

  it('registra apontamento, reduz o saldo e guarda o apontamento para persistir', () => {
    const order = makeProductionOrder({ required_qty: 56 });
    const user_id = new UniqueEntityID('user-1');

    const result = order.registerProduction(20, user_id);

    expect(result.isRight()).toBe(true);
    expect(order.produced_qty).toBe(20);
    expect(order.balance_qty).toBe(36);

    const entries = order.pullNewEntries();

    expect(entries).toHaveLength(1);
    expect(entries[0].quantity).toBe(20);
    expect(entries[0].user_id).toBe(user_id);
    expect(order.pullNewEntries()).toHaveLength(0);
  });

  it.each([0, -1, 1.5, 57])(
    'rejeita apontamento de %s sem alterar a OP',
    (quantity) => {
      const order = makeProductionOrder({ required_qty: 56 });

      const result = order.registerProduction(quantity, new UniqueEntityID());

      expect(result.isLeft()).toBe(true);
      expect(result.value).toBeInstanceOf(InvalidProductionQuantityError);
      expect(order.produced_qty).toBe(0);
      expect(order.pullNewEntries()).toHaveLength(0);
    },
  );

  it('rejeita realizado maior que o necessário na criação', () => {
    const valid = makeProductionOrder();

    const result = ProductionOrder.create({
      number: '1',
      machine_id: valid.machine_id,
      product: valid.product,
      schedule_date: valid.schedule_date,
      lot: valid.lot,
      component: valid.component,
      dimensions: valid.dimensions,
      gauge: null,
      due_date: valid.due_date,
      required_qty: 10,
      produced_qty: 11,
      previous_activity_qty: 0,
      pieces_per_cycle: 1,
      setup_seconds: 0,
      piece_seconds: 0,
    });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(InvalidProductionOrderError);
  });

  it('na reimportação mantém o maior realizado entre sistema e ERP', () => {
    const order = makeProductionOrder({ required_qty: 100 });

    order.registerProduction(30, new UniqueEntityID());

    const planning = {
      machine_id: order.machine_id,
      product: order.product,
      schedule_date: order.schedule_date,
      lot: order.lot,
      component: order.component,
      dimensions: order.dimensions,
      gauge: order.gauge,
      informed_area_m2: null,
      due_date: '2026-12-01',
      required_qty: 120,
      previous_activity_qty: 0,
      pieces_per_cycle: 1,
      setup_seconds: 1,
      piece_seconds: 1,
    };

    expect(order.updatePlanning(planning, 10).isRight()).toBe(true);
    expect(order.produced_qty).toBe(30);
    expect(order.required_qty).toBe(120);

    expect(order.updatePlanning(planning, 50).isRight()).toBe(true);
    expect(order.produced_qty).toBe(50);
  });
});
