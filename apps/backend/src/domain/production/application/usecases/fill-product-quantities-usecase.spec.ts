import { beforeEach, describe, expect, it } from 'vitest';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { LotSchedule } from '../../enterprise/lot-schedule.ts';
import {
  makeProduct,
  makeProductComponent,
} from '../../../../../test/factories/make-product.ts';
import { makeProductionOrder } from '../../../../../test/factories/make-production-order.ts';
import { LotSchedulesRepositoryInMemory } from '../../../../../test/repository-in-memory/lot-schedules-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import { ProductsRepositoryInMemory } from '../../../../../test/repository-in-memory/products-repository-in-memory.ts';
import { FillProductQuantitiesUseCase } from './fill-product-quantities-usecase.ts';

const drill = new UniqueEntityID();

function lot(lotNumber: string, product: string, quantity: number | null) {
  return LotSchedule.create({
    line: 'Linha',
    lot: lotNumber,
    product,
    quantity,
    sectors: {},
    source_line: 2,
    imported_at: new Date(),
  });
}

function order(lotNumber: string, required_qty: number, component = '683118') {
  return makeProductionOrder({
    product: '9638BN - Cama King',
    component: `${component} - Barra`,
    machine_id: drill,
    lot: lotNumber,
    required_qty,
  });
}

function productWithoutQuantity(...codes: string[]) {
  return makeProduct({
    code: '9638BN',
    components: codes.map((component_code) =>
      makeProductComponent({
        component_code,
        machine_id: drill,
        quantity_per_product: null,
      }),
    ),
  });
}

describe('FillProductQuantitiesUseCase', () => {
  let products: ProductsRepositoryInMemory;
  let lots: LotSchedulesRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;
  let sut: FillProductQuantitiesUseCase;

  beforeEach(() => {
    products = new ProductsRepositoryInMemory();
    lots = new LotSchedulesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    sut = new FillProductQuantitiesUseCase(products, lots, orders);
  });

  it('preenche a quantidade pela planilha de lotes e pelas OPs do lote', async () => {
    products.items.push(productWithoutQuantity('683118'));
    lots.items.push(lot('1118', '9638BN - Cama King', 180));
    orders.items.push(order('1118', 360));

    const result = await sut.execute();

    expect(result.value).toEqual({
      components_filled: 1,
      products_updated: ['9638BN'],
      components_still_missing: 0,
    });
    expect(products.items[0].components[0]).toMatchObject({
      quantity_per_product: 2,
      needs_review: false,
    });
  });

  it('não preenche quando os lotes dão quantidades diferentes', async () => {
    products.items.push(productWithoutQuantity('683118'));
    lots.items.push(
      lot('1118', '9638BN - Cama King', 180),
      lot('1123', '9638BN - Cama King', 90),
    );
    orders.items.push(order('1118', 360), order('1123', 360));

    const result = await sut.execute();

    expect(result.value).toMatchObject({
      components_filled: 0,
      components_still_missing: 1,
    });
    expect(products.items[0].components[0].quantity_per_product).toBeNull();
  });

  it('conta as peças que continuam sem lote na planilha', async () => {
    products.items.push(productWithoutQuantity('683118', '683120'));
    lots.items.push(lot('1118', '9638BN - Cama King', 180));
    orders.items.push(order('1118', 360));

    const result = await sut.execute();

    expect(result.value).toEqual({
      components_filled: 1,
      products_updated: ['9638BN'],
      components_still_missing: 1,
    });
  });

  it('não altera quantidade já cadastrada', async () => {
    products.items.push(
      makeProduct({
        code: '9638BN',
        components: [
          makeProductComponent({
            component_code: '683118',
            machine_id: drill,
            quantity_per_product: 4,
          }),
        ],
      }),
    );
    lots.items.push(lot('1118', '9638BN - Cama King', 180));
    orders.items.push(order('1118', 360));

    const result = await sut.execute();

    expect(result.value).toMatchObject({ components_filled: 0 });
    expect(products.items[0].components[0].quantity_per_product).toBe(4);
  });
});
