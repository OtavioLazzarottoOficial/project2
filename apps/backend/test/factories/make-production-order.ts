import { faker } from '@faker-js/faker';
import { UniqueEntityID } from '../../src/core/entities/unique-entity-id.ts';
import { DimensionsObjectValue } from '../../src/domain/production/enterprise/object-values/dimensions-object-value.ts';
import {
  ProductionOrder,
  type ProductionOrderProps,
} from '../../src/domain/production/enterprise/production-order.ts';

export function makeDimensions(text = '420 x 60 x 19 mm') {
  const result = DimensionsObjectValue.parse(text);

  if (result.isLeft()) {
    throw result.value;
  }

  return result.value;
}

export function makeProductionOrder(
  overrides: Partial<ProductionOrderProps> = {},
  id?: UniqueEntityID,
) {
  const required_qty =
    overrides.required_qty ?? faker.number.int({ min: 10, max: 400 });
  const date = faker.date.between({ from: '2026-11-01', to: '2026-11-30' });
  const isoDate = date.toISOString().slice(0, 10);

  const result = ProductionOrder.create(
    {
      number: faker.string.numeric(8),
      machine_id: new UniqueEntityID(),
      product: `${faker.string.numeric(4)} - ${faker.commerce.productName()}`,
      schedule_date: isoDate,
      lot: faker.string.numeric(4),
      component: `${faker.string.numeric(6)} - ${faker.commerce.product()}`,
      dimensions: makeDimensions(),
      gauge: 'Ripa de 73x22 mm (68x21,5)',
      due_date: isoDate,
      required_qty,
      previous_activity_qty: required_qty,
      pieces_per_cycle: 1,
      setup_seconds: faker.number.int({ min: 1, max: 1800 }),
      piece_seconds: faker.number.int({ min: 1, max: 120 }),
      ...overrides,
    },
    id,
  );

  if (result.isLeft()) {
    throw result.value;
  }

  return result.value;
}
