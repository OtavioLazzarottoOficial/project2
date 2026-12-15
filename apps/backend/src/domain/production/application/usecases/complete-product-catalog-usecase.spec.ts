import { beforeEach, describe, expect, it } from 'vitest';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { LotSchedule } from '../../enterprise/lot-schedule.ts';
import {
  makeDimensions,
  makeProductionOrder,
} from '../../../../../test/factories/make-production-order.ts';
import {
  makeProduct,
  makeProductComponent,
} from '../../../../../test/factories/make-product.ts';
import { LotSchedulesRepositoryInMemory } from '../../../../../test/repository-in-memory/lot-schedules-repository-in-memory.ts';
import { ProductsRepositoryInMemory } from '../../../../../test/repository-in-memory/products-repository-in-memory.ts';
import { CompleteProductCatalogUseCase } from './complete-product-catalog-usecase.ts';

const drill = new UniqueEntityID();
const saw = new UniqueEntityID();

function order(overrides: Parameters<typeof makeProductionOrder>[0] = {}) {
  return makeProductionOrder({
    product: '9638BN - Cama King (Barras) Grain Montauk',
    component: '683118 - Barra Laminada Queen/king',
    machine_id: drill,
    lot: '1118',
    dimensions: makeDimensions('2032 x 180 x 22 mm'),
    required_qty: 360,
    setup_seconds: 1450,
    piece_seconds: 8.57,
    pieces_per_cycle: 7,
    gauge: null,
    ...overrides,
  });
}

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

describe('CompleteProductCatalogUseCase', () => {
  let products: ProductsRepositoryInMemory;
  let lots: LotSchedulesRepositoryInMemory;
  let sut: CompleteProductCatalogUseCase;

  beforeEach(() => {
    products = new ProductsRepositoryInMemory();
    lots = new LotSchedulesRepositoryInMemory();
    sut = new CompleteProductCatalogUseCase(products, lots);
  });

  it('cria o produto com as peças a partir das OPs', async () => {
    const result = await sut.execute({
      orders: [
        order(),
        order({
          component: '683120 - Pé Cama King',
          dimensions: makeDimensions('400 x 60 x 60 mm'),
          machine_id: saw,
        }),
      ],
    });

    expect(result.value).toMatchObject({
      products_created: ['9638BN'],
      products_updated: [],
      components_added: 2,
      // Sem planilha de lotes não há quantidade por produto.
      components_to_review: 2,
      skipped: [],
    });

    const [product] = products.items;

    expect(product.name).toBe('Cama King (Barras) Grain Montauk');
    expect(product.needs_review).toBe(true);
    expect(product.components[0]).toMatchObject({
      component_code: '683118',
      component: 'Barra Laminada Queen/king',
      quantity_per_product: null,
      setup_seconds: 1450,
      piece_seconds: 8.57,
      pieces_per_cycle: 7,
      review_note: null,
    });
    expect(product.components[0].dimensions.toString()).toBe(
      '2032 x 180 x 22 mm',
    );
    expect(product.components[0].machine_id.equals(drill)).toBe(true);
  });

  it('calcula a quantidade por produto pela planilha de lotes', async () => {
    lots.items.push(lot('1118', '9638BN - Cama King', 180));

    await sut.execute({ orders: [order()] });

    expect(products.items[0].components[0]).toMatchObject({
      quantity_per_product: 2,
      needs_review: false,
    });
  });

  it('não usa o lote de outro produto quando o lote tem vários', async () => {
    lots.items.push(
      lot('1118', '9605BN - Cama Queen', 180),
      lot('1118', '7358 - Cama Twin', 90),
    );

    await sut.execute({ orders: [order()] });

    expect(products.items[0].components[0].quantity_per_product).toBeNull();
  });

  it('só acrescenta as peças que faltam num produto já cadastrado', async () => {
    const kept = makeProductComponent({
      component_code: '683118',
      component: 'Barra conferida pelo PCP',
      machine_id: drill,
      setup_seconds: 60,
    });

    products.items.push(
      makeProduct({ code: '9638bn', name: 'Cama King', components: [kept] }),
    );

    const result = await sut.execute({
      orders: [order(), order({ machine_id: saw })],
    });

    expect(result.value).toMatchObject({
      products_created: [],
      products_updated: ['9638bn'],
      components_added: 1,
    });

    const [product] = products.items;

    expect(product.name).toBe('Cama King');
    expect(product.components).toHaveLength(2);
    expect(product.components[0]).toMatchObject({
      component: 'Barra conferida pelo PCP',
      setup_seconds: 60,
    });
    expect(product.components[1].machine_id.equals(saw)).toBe(true);
  });

  it('não muda nada quando o produto já tem todas as peças', async () => {
    products.items.push(
      makeProduct({
        code: '9638BN',
        components: [
          makeProductComponent({ component_code: '683118', machine_id: drill }),
        ],
      }),
    );

    const result = await sut.execute({ orders: [order()] });

    expect(result.value).toMatchObject({
      products_created: [],
      products_updated: [],
      components_added: 0,
    });
  });

  it('marca para conferir a peça com tempos diferentes entre OPs', async () => {
    lots.items.push(
      lot('1118', '9638BN - Cama King', 180),
      lot('1123', '9638BN - Cama King', 180),
    );

    const result = await sut.execute({
      orders: [
        order({ number: '42041150' }),
        order({ number: '42041160', lot: '1123', piece_seconds: 12 }),
      ],
    });

    expect(result.value).toMatchObject({
      components_added: 1,
      components_to_review: 1,
    });
    expect(products.items[0].components[0]).toMatchObject({
      piece_seconds: 8.57,
      quantity_per_product: 2,
      review_note: expect.stringContaining('42041160'),
    });
  });

  it('não acusa diferença só pelo arredondamento do tempo por peça', async () => {
    const result = await sut.execute({
      orders: [
        order({ number: '42041151', required_qty: 40, piece_seconds: 8.55 }),
        order({ number: '42041150', required_qty: 360, piece_seconds: 8.57 }),
      ],
    });

    expect(result.value).toMatchObject({ components_added: 1 });
    // Usa o tempo da OP com mais peças, que tem a fração mais exata.
    expect(products.items[0].components[0]).toMatchObject({
      piece_seconds: 8.57,
      review_note: null,
    });
  });

  it('ignora produto ou peça fora do formato "código - nome"', async () => {
    const result = await sut.execute({
      orders: [
        order({ product: 'Produto sem código' }),
        order({ component: 'Peça sem código' }),
      ],
    });

    expect(products.items).toHaveLength(0);
    expect(result.value?.skipped).toEqual([
      expect.objectContaining({ product: 'Produto sem código' }),
      expect.objectContaining({ component: 'Peça sem código' }),
    ]);
  });
});
