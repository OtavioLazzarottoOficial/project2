import { Injectable } from '@nestjs/common';
import { right, type Either } from '../../../../core/either.ts';
import type { Product } from '../../enterprise/product.ts';
import { LotSchedulesRepository } from '../repositories/lot-schedules-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { ProductsRepository } from '../repositories/products-repository.ts';
import {
  groupSchedulesByLot,
  quantityPerProduct,
  splitCodeAndName,
} from './product-catalog-rules.ts';

export interface ProductQuantitiesSummary {
  /** Peças que receberam a quantidade por produto. */
  components_filled: number;
  /** Códigos dos produtos alterados. */
  products_updated: string[];
  /** Peças que continuam sem quantidade (lote não encontrado ou divergente). */
  components_still_missing: number;
}

export type FillProductQuantitiesUseCaseResponse = Either<
  null,
  ProductQuantitiesSummary
>;

/** Produto, peça e máquina, sem diferenciar maiúsculas. */
function componentKey(
  productCode: string,
  componentCode: string,
  machineId: string,
) {
  return `${productCode.toLowerCase()}|${componentCode.toLowerCase()}|${machineId}`;
}

/**
 * Preenche a quantidade por produto das peças cadastradas pela importação
 * que ainda não a têm, usando a planilha de prazos por lote e as OPs desses
 * lotes (Nec da OP ÷ quantidade do lote). Roda depois de importar a planilha,
 * para o caso de o sequenciamento ter sido importado antes dela.
 *
 * Só preenche quando todos os lotes encontrados dão a mesma quantidade; nunca
 * altera uma quantidade já cadastrada.
 */
@Injectable()
export class FillProductQuantitiesUseCase {
  constructor(
    private readonly productsRepository: ProductsRepository,
    private readonly lotSchedulesRepository: LotSchedulesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(): Promise<FillProductQuantitiesUseCaseResponse> {
    const summary: ProductQuantitiesSummary = {
      components_filled: 0,
      products_updated: [],
      components_still_missing: 0,
    };
    const products = (await this.productsRepository.findMany()).filter(
      (product) => product.components_without_quantity.length > 0,
    );

    if (products.length === 0) return right(summary);

    const schedulesByLot = groupSchedulesByLot(
      await this.lotSchedulesRepository.findMany(),
    );
    const orders = await this.productionOrdersRepository.findManyByLots([
      ...schedulesByLot.keys(),
    ]);
    const quantities = new Map<string, Set<number>>();

    for (const order of orders) {
      const product = splitCodeAndName(order.product);
      const component = splitCodeAndName(order.component);

      if (!product || !component) continue;

      const quantity = quantityPerProduct(order, product.code, schedulesByLot);

      if (quantity === null) continue;

      const key = componentKey(
        product.code,
        component.code,
        order.machine_id.toString(),
      );
      const found = quantities.get(key) ?? new Set<number>();

      found.add(quantity);
      quantities.set(key, found);
    }

    for (const product of products) {
      if (this.fill(product, quantities, summary)) {
        await this.productsRepository.save(product);
        summary.products_updated.push(product.code);
      }
    }

    return right(summary);
  }

  private fill(
    product: Product,
    quantities: Map<string, Set<number>>,
    summary: ProductQuantitiesSummary,
  ) {
    let changed = false;

    for (const component of product.components_without_quantity) {
      const found = quantities.get(
        componentKey(
          product.code,
          component.component_code,
          component.machine_id.toString(),
        ),
      );

      if (
        found?.size === 1 &&
        product.fillQuantityPerProduct(component, [...found][0])
      ) {
        summary.components_filled++;
        changed = true;

        continue;
      }

      summary.components_still_missing++;
    }

    return changed;
  }
}
