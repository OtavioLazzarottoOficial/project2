import { faker } from '@faker-js/faker';
import { UniqueEntityID } from '../../src/core/entities/unique-entity-id.ts';
import {
  Product,
  type ProductProps,
} from '../../src/domain/production/enterprise/product.ts';
import {
  ProductComponent,
  type ProductComponentInput,
} from '../../src/domain/production/enterprise/product-component.ts';

export function makeProductComponent(
  overrides: Partial<ProductComponentInput> = {},
  id?: UniqueEntityID,
) {
  const result = ProductComponent.create(
    {
      component_code: faker.string.numeric(6),
      component: faker.commerce.productName(),
      length_mm: faker.number.int({ min: 100, max: 2000 }),
      width_mm: faker.number.int({ min: 20, max: 600 }),
      thickness_mm: faker.number.int({ min: 10, max: 60 }),
      quantity_per_product: faker.number.int({ min: 1, max: 8 }),
      gauge: null,
      machine_id: new UniqueEntityID(),
      setup_seconds: faker.number.int({ min: 0, max: 1800 }),
      piece_seconds: faker.number.int({ min: 1, max: 120 }),
      pieces_per_cycle: 1,
      ...overrides,
    },
    id,
  );

  if (result.isLeft()) {
    throw result.value;
  }

  return result.value;
}

export function makeProduct(
  overrides: Partial<ProductProps> = {},
  id?: UniqueEntityID,
) {
  const result = Product.create(
    {
      code: faker.string.alphanumeric({ length: 5, casing: 'upper' }),
      name: faker.commerce.productName(),
      components: [makeProductComponent()],
      ...overrides,
    },
    id,
  );

  if (result.isLeft()) {
    throw result.value;
  }

  return result.value;
}
