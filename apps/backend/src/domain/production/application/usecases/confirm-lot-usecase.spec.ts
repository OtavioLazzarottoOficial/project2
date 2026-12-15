import { beforeEach, describe, expect, it } from 'vitest';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { makeProductionOrder } from '../../../../../test/factories/make-production-order.ts';
import { LotConfirmationsRepositoryInMemory } from '../../../../../test/repository-in-memory/lot-confirmations-repository-in-memory.ts';
import { LotSchedulesRepositoryInMemory } from '../../../../../test/repository-in-memory/lot-schedules-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import { LotSchedule } from '../../enterprise/lot-schedule.ts';
import { LotNotFoundError } from '../errors/lot-not-found-error.ts';
import { ConfirmLotUseCase } from './confirm-lot-usecase.ts';
import { ListLotSchedulesUseCase } from './list-lot-schedules-usecase.ts';

describe('Ok do PCP no lote', () => {
  let schedules: LotSchedulesRepositoryInMemory;
  let confirmations: LotConfirmationsRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;

  beforeEach(() => {
    schedules = new LotSchedulesRepositoryInMemory();
    confirmations = new LotConfirmationsRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    schedules.items.push(
      LotSchedule.create({
        line: 'Linha dos montados',
        lot: '1115',
        product: 'CRIADO MUDO',
        quantity: 400,
        sectors: {},
        source_line: 3,
      }),
    );
  });

  it('dá e tira o ok do lote; a lista traz o ok e as OPs pendentes do lote', async () => {
    const machine = makeMachine();

    orders.items.push(
      makeProductionOrder({
        lot: '1115',
        machine_id: machine.id,
        required_qty: 10,
        produced_qty: 10,
      }),
      makeProductionOrder({
        lot: '1115',
        machine_id: machine.id,
        required_qty: 10,
        produced_qty: 4,
      }),
      makeProductionOrder({ lot: '9999', machine_id: machine.id }),
    );

    const sut = new ConfirmLotUseCase(schedules, confirmations);
    const list = new ListLotSchedulesUseCase(schedules, confirmations, orders);

    await sut.execute({
      line: 'Linha dos montados',
      lot: '1115',
      confirmed: true,
      user_id: 'u1',
    });

    const listed = await list.execute();

    expect(
      listed.isRight() && listed.value.confirmations.map((c) => c.lot),
    ).toEqual(['1115']);
    expect(listed.isRight() && listed.value.lot_orders).toEqual([
      { lot: '1115', total: 2, pending: 1 },
    ]);

    await sut.execute({
      line: 'Linha dos montados',
      lot: '1115',
      confirmed: false,
      user_id: 'u1',
    });

    expect(confirmations.items).toHaveLength(0);
  });

  it('não dá ok em lote que não está na planilha da linha', async () => {
    const sut = new ConfirmLotUseCase(schedules, confirmations);
    const result = await sut.execute({
      line: 'Outra linha',
      lot: '1115',
      confirmed: true,
      user_id: 'u1',
    });

    expect(result.value).toBeInstanceOf(LotNotFoundError);
  });
});
