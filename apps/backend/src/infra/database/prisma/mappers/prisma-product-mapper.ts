import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { Product } from '../../../../domain/production/enterprise/product.ts';
import { ProductComponent } from '../../../../domain/production/enterprise/product-component.ts';
import { InvalidPersistedDataError } from '../../../errors/invalid-persisted-data-error.ts';
import type {
  Product as PrismaProduct,
  ProductComponent as PrismaProductComponent,
} from '../generated/client.ts';

export type PrismaProductWithComponents = PrismaProduct & {
  components: PrismaProductComponent[];
};

export class PrismaProductMapper {
  static toDomain(raw: PrismaProductWithComponents): Product {
    const components = [...raw.components]
      .sort((a, b) => a.position - b.position)
      .map((item) => PrismaProductMapper.componentToDomain(item));

    const result = Product.create(
      {
        code: raw.code,
        name: raw.name,
        active: raw.active,
        components,
        created_at: raw.created_at,
        updated_at: raw.updated_at,
      },
      new UniqueEntityID(raw.id),
    );

    if (result.isLeft()) {
      throw new InvalidPersistedDataError(
        'produto',
        raw.id,
        result.value.message,
      );
    }

    return result.value;
  }

  static componentToDomain(raw: PrismaProductComponent): ProductComponent {
    const result = ProductComponent.create(
      {
        component_code: raw.component_code,
        component: raw.component,
        length_mm: raw.length_mm,
        width_mm: raw.width_mm,
        thickness_mm: raw.thickness_mm,
        quantity_per_product: raw.quantity_per_product,
        gauge: raw.gauge,
        machine_id: new UniqueEntityID(raw.machine_id),
        setup_seconds: raw.setup_seconds,
        piece_seconds: raw.piece_seconds,
        pieces_per_cycle: raw.pieces_per_cycle,
        review_note: raw.review_note,
      },
      new UniqueEntityID(raw.id),
    );

    if (result.isLeft()) {
      throw new InvalidPersistedDataError(
        'peça de produto',
        raw.id,
        result.value.message,
      );
    }

    return result.value;
  }

  static toPrisma(product: Product) {
    return {
      id: product.id.toString(),
      code: product.code,
      name: product.name,
      active: product.active,
      created_at: product.created_at,
      updated_at: product.updated_at,
    };
  }

  static componentsToPrisma(product: Product) {
    return product.components.map((item, position) => ({
      id: item.id.toString(),
      product_id: product.id.toString(),
      position,
      component_code: item.component_code,
      component: item.component,
      length_mm: item.dimensions.length_mm,
      width_mm: item.dimensions.width_mm,
      thickness_mm: item.dimensions.thickness_mm,
      quantity_per_product: item.quantity_per_product,
      gauge: item.gauge,
      machine_id: item.machine_id.toString(),
      setup_seconds: item.setup_seconds,
      piece_seconds: item.piece_seconds,
      pieces_per_cycle: item.pieces_per_cycle,
      review_note: item.review_note,
    }));
  }
}
