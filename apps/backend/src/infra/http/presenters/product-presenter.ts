import type { Product } from '../../../domain/production/enterprise/product.ts';
import type { ProductComponent } from '../../../domain/production/enterprise/product-component.ts';

export class ProductPresenter {
  static toHTTP(product: Product) {
    return {
      id: product.id.toString(),
      code: product.code,
      name: product.name,
      active: product.active,
      needs_review: product.needs_review,
      components: product.components.map((item) =>
        ProductPresenter.componentToHTTP(item),
      ),
      created_at: product.created_at.toISOString(),
      updated_at: product.updated_at?.toISOString() ?? null,
    };
  }

  static componentToHTTP(item: ProductComponent) {
    return {
      id: item.id.toString(),
      component_code: item.component_code,
      component: item.component,
      length_mm: item.dimensions.length_mm,
      width_mm: item.dimensions.width_mm,
      thickness_mm: item.dimensions.thickness_mm,
      dimensions: item.dimensions.toString(),
      quantity_per_product: item.quantity_per_product,
      gauge: item.gauge,
      machine_id: item.machine_id.toString(),
      setup_seconds: item.setup_seconds,
      piece_seconds: item.piece_seconds,
      pieces_per_cycle: item.pieces_per_cycle,
      review_note: item.review_note,
      needs_review: item.needs_review,
    };
  }
}
