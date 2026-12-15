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

  it('reimportação mantém a OP na máquina para onde o PCP a moveu', () => {
    const erpMachine = new UniqueEntityID();
    const chosen = new UniqueEntityID();
    const order = makeProductionOrder({ machine_id: erpMachine, sequence: 4 });

    order.transferTo(chosen);
    order.placeAt(2);

    const planning = {
      machine_id: erpMachine,
      product: order.product,
      schedule_date: order.schedule_date,
      lot: order.lot,
      component: order.component,
      dimensions: order.dimensions,
      gauge: order.gauge,
      informed_area_m2: null,
      due_date: '2026-12-01',
      required_qty: order.required_qty,
      previous_activity_qty: 0,
      pieces_per_cycle: 1,
      setup_seconds: 1,
      piece_seconds: 1,
    };

    expect(order.updatePlanning(planning, 0).isRight()).toBe(true);
    expect(order.machine_id.equals(chosen)).toBe(true);
    expect(order.original_machine_id?.equals(erpMachine)).toBe(true);
    expect(order.sequence).toBe(2);
    expect(order.due_date).toBe('2026-12-01');

    // O ERP passou a programar a OP na máquina escolhida: a troca deixa de existir.
    expect(
      order.updatePlanning({ ...planning, machine_id: chosen }, 0).isRight(),
    ).toBe(true);
    expect(order.original_machine_id).toBeNull();
  });

  it('corrige o realizado para menos e recalcula saldo e tempo restante', () => {
    const order = makeProductionOrder({ required_qty: 1000, piece_seconds: 3 });
    const user = new UniqueEntityID();

    order.registerProduction(1000, user);
    expect(order.is_completed).toBe(true);
    order.pullNewEntries();

    const result = order.correctProducedQty(800, user);

    expect(result.isRight()).toBe(true);
    expect(order.produced_qty).toBe(800);
    expect(order.balance_qty).toBe(200);
    expect(order.production_seconds).toBe(600);
    expect(order.is_completed).toBe(false);
    expect(order.pullNewEntries().map((entry) => entry.quantity)).toEqual([
      -200,
    ]);
  });

  it('rejeita correção negativa, acima do necessário ou sem mudança', () => {
    const order = makeProductionOrder({ required_qty: 100, produced_qty: 10 });
    const user = new UniqueEntityID();

    expect(order.correctProducedQty(-1, user).isLeft()).toBe(true);
    expect(order.correctProducedQty(101, user).isLeft()).toBe(true);
    expect(order.correctProducedQty(10, user).isLeft()).toBe(true);
    expect(order.produced_qty).toBe(10);
  });

  it('guarda o dia escolhido pelo PCP e a reimportação não o altera', () => {
    const order = makeProductionOrder({ due_date: '2026-11-30' });

    order.planFor('2026-12-02');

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
      required_qty: order.required_qty,
      previous_activity_qty: 0,
      pieces_per_cycle: 1,
      setup_seconds: 1,
      piece_seconds: 1,
    };

    expect(order.updatePlanning(planning, 0).isRight()).toBe(true);
    expect(order.planned_date).toBe('2026-12-02');

    order.planFor(null);
    expect(order.planned_date).toBeNull();
  });

  it('separa a OP para reorganizar e sai de lá ao ganhar um dia', () => {
    const order = makeProductionOrder();

    order.planFor('2026-12-02');
    order.putOnHold();
    expect(order.on_hold).toBe(true);
    expect(order.planned_date).toBeNull();

    order.planFor('2026-12-03');
    expect(order.on_hold).toBe(false);
    expect(order.planned_date).toBe('2026-12-03');

    order.putOnHold();
    order.planFor(null);
    expect(order.on_hold).toBe(false);
  });

  it('reimportação mantém os tempos ajustados pelo PCP', () => {
    const order = makeProductionOrder({
      setup_seconds: 100,
      piece_seconds: 10,
    });

    expect(
      order
        .updateTimes({
          setup_seconds: 300,
          piece_seconds: 7.5,
          pieces_per_cycle: 2,
        })
        .isRight(),
    ).toBe(true);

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
      required_qty: order.required_qty,
      previous_activity_qty: 0,
      pieces_per_cycle: 1,
      setup_seconds: 100,
      piece_seconds: 10,
    };

    expect(order.updatePlanning(planning, 0).isRight()).toBe(true);
    expect(order.setup_seconds).toBe(300);
    expect(order.piece_seconds).toBe(7.5);
    expect(order.pieces_per_cycle).toBe(2);
    expect(order.due_date).toBe('2026-12-01');
  });
});
