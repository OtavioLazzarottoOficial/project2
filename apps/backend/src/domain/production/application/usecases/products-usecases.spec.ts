import { beforeEach, describe, expect, it } from 'vitest';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { makeProduct } from '../../../../../test/factories/make-product.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { ProductsRepositoryInMemory } from '../../../../../test/repository-in-memory/products-repository-in-memory.ts';
import { InvalidProductError } from '../../enterprise/errors/invalid-product-error.ts';
import type { Machine } from '../../enterprise/machine.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { ProductCodeAlreadyInUseError } from '../errors/product-code-already-in-use-error.ts';
import { ProductNotFoundError } from '../errors/product-not-found-error.ts';
import {
  CreateProductUseCase,
  DeleteProductUseCase,
  GetProductUseCase,
  ListProductsUseCase,
  UpdateProductUseCase,
  type ProductComponentRequest,
} from './products-usecases.ts';

describe('Cadastro de produtos', () => {
  let products: ProductsRepositoryInMemory;
  let machines: MachinesRepositoryInMemory;
  let cnc: Machine;
  let tupia: Machine;

  function piece(
    overrides: Partial<ProductComponentRequest> = {},
  ): ProductComponentRequest {
    return {
      component_code: '691620',
      component: 'Travessa Frontal',
      length_mm: 704,
      width_mm: 88,
      thickness_mm: 33,
      quantity_per_product: 2,
      gauge: 'Finger 19mm',
      machine_id: cnc.id.toString(),
      setup_seconds: 1600,
      piece_seconds: 33,
      pieces_per_cycle: 1,
      ...overrides,
    };
  }

  beforeEach(() => {
    products = new ProductsRepositoryInMemory();
    machines = new MachinesRepositoryInMemory();
    cnc = makeMachine({ name: 'PO CNC Bacci Jet 798' });
    tupia = makeMachine({ name: 'Tupia' });
    machines.items.push(cnc, tupia);
  });

  describe('criar', () => {
    let sut: CreateProductUseCase;

    beforeEach(() => {
      sut = new CreateProductUseCase(products, machines);
    });

    it('cadastra o produto com as peças, máquina e tempos', async () => {
      const result = await sut.execute({
        code: ' 9685A ',
        name: ' Cômoda 6 Gavetas Grain Montauk ',
        components: [
          piece(),
          piece({
            component_code: '683153',
            component: 'Pé',
            length_mm: 410,
            width_mm: 59,
            thickness_mm: 59,
            quantity_per_product: 4,
            gauge: '  ',
            machine_id: tupia.id.toString(),
            setup_seconds: 1,
            piece_seconds: 30,
            pieces_per_cycle: 2,
          }),
        ],
      });

      expect(result.isRight()).toBe(true);
      expect(products.items).toHaveLength(1);

      const [saved] = products.items;

      expect(saved.code).toBe('9685A');
      expect(saved.name).toBe('Cômoda 6 Gavetas Grain Montauk');
      expect(saved.active).toBe(true);
      expect(
        saved.components.map((c) => [
          c.component_code,
          c.dimensions.toString(),
          c.quantity_per_product,
          c.gauge,
          c.machine_id.toString(),
          c.setup_seconds,
          c.piece_seconds,
          c.pieces_per_cycle,
        ]),
      ).toEqual([
        [
          '691620',
          '704 x 88 x 33 mm',
          2,
          'Finger 19mm',
          cnc.id.toString(),
          1600,
          33,
          1,
        ],
        ['683153', '410 x 59 x 59 mm', 4, null, tupia.id.toString(), 1, 30, 2],
      ]);
    });

    it('calcula o tempo de máquina de uma peça para N produtos', async () => {
      const result = await sut.execute({
        code: '9685A',
        name: 'Cômoda 6',
        components: [piece({ quantity_per_product: 2, setup_seconds: 600 })],
      });

      expect(
        result.isRight() &&
          result.value.product.components[0].machineSecondsFor(10),
      ).toBe(600 + 33 * 2 * 10);
    });

    it('aceita a mesma peça em máquinas diferentes', async () => {
      const result = await sut.execute({
        code: '9685A',
        name: 'Cômoda 6',
        components: [piece(), piece({ machine_id: tupia.id.toString() })],
      });

      expect(result.isRight()).toBe(true);
    });

    it('recusa código repetido sem diferenciar maiúsculas', async () => {
      products.items.push(makeProduct({ code: '9685A' }));

      const result = await sut.execute({
        code: '9685a',
        name: 'Outra',
        components: [piece()],
      });

      expect(result.value).toBeInstanceOf(ProductCodeAlreadyInUseError);
      expect(products.items).toHaveLength(1);
    });

    it('recusa máquina inexistente', async () => {
      const result = await sut.execute({
        code: '9685A',
        name: 'Cômoda 6',
        components: [piece({ machine_id: 'nao-existe' })],
      });

      expect(result.value).toBeInstanceOf(MachineNotFoundError);
      expect(products.items).toHaveLength(0);
    });

    it.each([
      [{ code: ' ' }, 'código do produto'],
      [{ name: '' }, 'nome do produto'],
    ])('recusa produto sem %o', async (override, message) => {
      const result = await sut.execute({
        code: '9685A',
        name: 'Cômoda 6',
        components: [piece()],
        ...override,
      });

      expect(result.value).toBeInstanceOf(InvalidProductError);
      expect((result.value as Error).message).toContain(message);
      expect(products.items).toHaveLength(0);
    });

    it.each([
      [{ component_code: '' }, 'código da peça'],
      [{ component: ' ' }, 'descrição'],
      [{ width_mm: 0 }, 'dimensões'],
      [{ quantity_per_product: 1.5 }, 'quantidade por produto'],
      [{ setup_seconds: -1 }, 'setup'],
      [{ piece_seconds: 0 }, 'tempo por peça'],
      [{ pieces_per_cycle: 0 }, 'Peças por ciclo'],
    ])('recusa peça com %o', async (override, message) => {
      const result = await sut.execute({
        code: '9685A',
        name: 'Cômoda 6',
        components: [piece(override)],
      });

      expect(result.value).toBeInstanceOf(InvalidProductError);
      expect((result.value as Error).message).toContain(message);
      expect(products.items).toHaveLength(0);
    });

    it('recusa a mesma peça duas vezes na mesma máquina', async () => {
      const result = await sut.execute({
        code: '9685A',
        name: 'Cômoda 6',
        components: [piece(), piece({ component: 'Duplicada' })],
      });

      expect(result.value).toBeInstanceOf(InvalidProductError);
      expect(products.items).toHaveLength(0);
    });
  });

  describe('editar', () => {
    let sut: UpdateProductUseCase;

    beforeEach(() => {
      sut = new UpdateProductUseCase(products, machines);
    });

    it('altera dados, mantém peças com id e substitui as demais', async () => {
      const created = await new CreateProductUseCase(
        products,
        machines,
      ).execute({
        code: '9685A',
        name: 'Cômoda 6',
        components: [piece(), piece({ component_code: '683153' })],
      });

      if (created.isLeft()) throw created.value;

      const product = created.value.product;
      const [kept] = product.components;

      const result = await sut.execute({
        id: product.id.toString(),
        code: '9685A',
        name: 'Cômoda 6 Gavetas Grain Montauk',
        active: false,
        components: [
          piece({ id: kept.id.toString(), piece_seconds: 40 }),
          piece({ component_code: '700001', component: 'Lateral' }),
        ],
      });

      expect(result.isRight()).toBe(true);

      const saved = products.items[0];

      expect(saved.name).toBe('Cômoda 6 Gavetas Grain Montauk');
      expect(saved.active).toBe(false);
      expect(saved.updated_at).not.toBeNull();
      expect(saved.components.map((c) => c.component_code)).toEqual([
        '691620',
        '700001',
      ]);
      expect(saved.components[0].id.equals(kept.id)).toBe(true);
      expect(saved.components[0].piece_seconds).toBe(40);
    });

    it('recusa código já usado por outro produto', async () => {
      const product = makeProduct({ code: 'A1' });

      products.items.push(product, makeProduct({ code: 'B2' }));

      const result = await sut.execute({
        id: product.id.toString(),
        code: 'b2',
        name: product.name,
        components: [piece()],
      });

      expect(result.value).toBeInstanceOf(ProductCodeAlreadyInUseError);
      expect(products.items[0].code).toBe('A1');
    });

    it('mantém o produto como estava quando a peça é inválida', async () => {
      const product = makeProduct({ code: 'A1', name: 'Original' });

      products.items.push(product);

      const result = await sut.execute({
        id: product.id.toString(),
        code: 'A1',
        name: 'Novo',
        components: [piece({ piece_seconds: -5 })],
      });

      expect(result.value).toBeInstanceOf(InvalidProductError);
      expect(products.items[0].name).toBe('Original');
      expect(products.items[0].components).toHaveLength(1);
    });

    it('recusa produto inexistente', async () => {
      const result = await sut.execute({
        id: 'nao-existe',
        code: 'A1',
        name: 'X',
        components: [],
      });

      expect(result.value).toBeInstanceOf(ProductNotFoundError);
    });
  });

  it('lista por código, busca por id e exclui', async () => {
    const b = makeProduct({ code: 'B' });
    const a = makeProduct({ code: 'A' });

    products.items.push(b, a);

    const list = await new ListProductsUseCase(products).execute();

    expect(list.value?.products.map((p) => p.code)).toEqual(['A', 'B']);

    const get = new GetProductUseCase(products);

    expect((await get.execute(a.id.toString())).isRight()).toBe(true);
    expect((await get.execute('x')).value).toBeInstanceOf(ProductNotFoundError);

    const remove = new DeleteProductUseCase(products);

    expect((await remove.execute(a.id.toString())).isRight()).toBe(true);
    expect(products.items.map((p) => p.code)).toEqual(['B']);
    expect((await remove.execute('x')).value).toBeInstanceOf(
      ProductNotFoundError,
    );
  });
});
