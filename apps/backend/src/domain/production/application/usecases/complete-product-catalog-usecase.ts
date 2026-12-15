import { Injectable } from '@nestjs/common';
import { right, type Either } from '../../../../core/either.ts';
import type { LotSchedule } from '../../enterprise/lot-schedule.ts';
import { Product } from '../../enterprise/product.ts';
import { ProductComponent } from '../../enterprise/product-component.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { LotSchedulesRepository } from '../repositories/lot-schedules-repository.ts';
import { ProductsRepository } from '../repositories/products-repository.ts';
import {
  groupSchedulesByLot,
  quantityPerProduct,
  splitCodeAndName,
} from './product-catalog-rules.ts';

export interface CompleteProductCatalogUseCaseRequest {
  /** OPs que acabaram de ser importadas (novas ou atualizadas). */
  orders: ProductionOrder[];
}

export interface SkippedCatalogItem {
  /** Texto do produto como veio na OP. */
  product: string;
  component: string | null;
  reason: string;
}

export interface ProductCatalogSummary {
  /** Códigos dos produtos criados. */
  products_created: string[];
  /** Códigos dos produtos que ganharam peças. */
  products_updated: string[];
  components_added: number;
  /** Peças acrescentadas que ficaram para o PCP conferir. */
  components_to_review: number;
  skipped: SkippedCatalogItem[];
}

export type CompleteProductCatalogUseCaseResponse = Either<
  null,
  ProductCatalogSummary
>;

const MAX_NAME = 200;

/**
 * O PDF mostra o tempo por peça em segundos inteiros e a fração é recuperada
 * pelo T. Produção: em OPs pequenas ela sai aproximada (8,55 s × 8,57 s).
 * Diferenças menores que isso não contam como tempos diferentes.
 */
const PIECE_TOLERANCE_SECONDS = 0.5;

/** Dimensões e tempos batem entre as OPs da mesma peça na mesma máquina. */
function sameData(a: ProductionOrder, b: ProductionOrder) {
  return (
    a.dimensions.toString() === b.dimensions.toString() &&
    a.setup_seconds === b.setup_seconds &&
    a.pieces_per_cycle === b.pieces_per_cycle &&
    Math.abs(a.piece_seconds - b.piece_seconds) < PIECE_TOLERANCE_SECONDS
  );
}

interface ComponentDraft {
  code: string;
  name: string;
  /** Primeira OP: dela saem dimensões e tempos. */
  order: ProductionOrder;
  /**
   * OP com mais peças entre as que batem com a primeira: dela sai o tempo
   * por peça, com a fração mais exata.
   */
  timing: ProductionOrder;
  /** OPs com dados diferentes dos da primeira. */
  divergent: ProductionOrder[];
  /** Quantidades por produto encontradas (null = lote sem quantidade). */
  quantities: (number | null)[];
}

interface ProductDraft {
  code: string;
  name: string;
  text: string;
  components: Map<string, ComponentDraft>;
}

/**
 * Completa o cadastro de produtos com o que veio do Mapa de Sequenciamento:
 * cria os produtos que não existem e acrescenta as peças (por máquina) que
 * faltam nos que existem. Nunca altera o que já está cadastrado.
 *
 * A quantidade por produto não vem no PDF: é calculada pela planilha de
 * prazos por lote (Nec da OP ÷ quantidade do lote). Sem ela, a peça fica
 * sem quantidade, para o PCP conferir.
 */
@Injectable()
export class CompleteProductCatalogUseCase {
  constructor(
    private readonly productsRepository: ProductsRepository,
    private readonly lotSchedulesRepository: LotSchedulesRepository,
  ) {}

  async execute({
    orders,
  }: CompleteProductCatalogUseCaseRequest): Promise<CompleteProductCatalogUseCaseResponse> {
    const summary: ProductCatalogSummary = {
      products_created: [],
      products_updated: [],
      components_added: 0,
      components_to_review: 0,
      skipped: [],
    };

    if (orders.length === 0) return right(summary);

    const schedulesByLot = groupSchedulesByLot(
      await this.lotSchedulesRepository.findMany(),
    );

    const drafts = this.group(orders, schedulesByLot, summary);

    for (const draft of drafts.values()) {
      await this.apply(draft, summary);
    }

    return right(summary);
  }

  private group(
    orders: ProductionOrder[],
    schedulesByLot: Map<string, LotSchedule[]>,
    summary: ProductCatalogSummary,
  ) {
    const drafts = new Map<string, ProductDraft>();
    const skippedTexts = new Set<string>();
    const skip = (item: SkippedCatalogItem) => {
      const key = `${item.product}|${item.component}`;

      if (skippedTexts.has(key)) return;

      skippedTexts.add(key);
      summary.skipped.push(item);
    };

    for (const order of orders) {
      const product = splitCodeAndName(order.product);

      if (!product) {
        skip({
          product: order.product,
          component: null,
          reason: 'O produto não está no formato "código - nome".',
        });

        continue;
      }

      const component = splitCodeAndName(order.component);

      if (!component) {
        skip({
          product: order.product,
          component: order.component,
          reason: 'A peça não está no formato "código - descrição".',
        });

        continue;
      }

      const productKey = product.code.toLowerCase();
      const draft = drafts.get(productKey) ?? {
        code: product.code,
        name: product.name,
        text: order.product,
        components: new Map<string, ComponentDraft>(),
      };

      drafts.set(productKey, draft);

      const componentKey = `${component.code.toLowerCase()}|${order.machine_id.toString()}`;
      const quantity = quantityPerProduct(order, product.code, schedulesByLot);
      const current = draft.components.get(componentKey);

      if (!current) {
        draft.components.set(componentKey, {
          code: component.code,
          name: component.name,
          order,
          timing: order,
          divergent: [],
          quantities: [quantity],
        });

        continue;
      }

      current.quantities.push(quantity);

      if (!sameData(order, current.order)) {
        current.divergent.push(order);
      } else if (order.required_qty > current.timing.required_qty) {
        current.timing = order;
      }
    }

    return drafts;
  }

  private buildComponent(draft: ComponentDraft) {
    const { order } = draft;
    const known = [
      ...new Set(draft.quantities.filter((value) => value !== null)),
    ];
    const notes: string[] = [];

    if (draft.divergent.length > 0) {
      const others = [
        ...new Set(draft.divergent.map((item) => item.number)),
      ].join(', ');

      notes.push(
        `Dimensões ou tempos diferentes entre as OPs (${others}); usados os da OP ${order.number}.`,
      );
    }

    if (known.length > 1) {
      notes.push(
        `Quantidade por produto diferente entre os lotes (${known.join(', ')}).`,
      );
    }

    return ProductComponent.create({
      component_code: draft.code,
      component: draft.name,
      length_mm: order.dimensions.length_mm,
      width_mm: order.dimensions.width_mm,
      thickness_mm: order.dimensions.thickness_mm,
      quantity_per_product: known.length === 1 ? known[0] : null,
      gauge: order.gauge,
      machine_id: order.machine_id,
      setup_seconds: order.setup_seconds,
      piece_seconds: draft.timing.piece_seconds,
      pieces_per_cycle: order.pieces_per_cycle,
      review_note: notes.length > 0 ? notes.join(' ') : null,
    });
  }

  private async apply(draft: ProductDraft, summary: ProductCatalogSummary) {
    const existing = await this.productsRepository.findByCode(draft.code);
    const components: ProductComponent[] = [];

    for (const component of draft.components.values()) {
      if (existing?.hasComponent(component.code, component.order.machine_id)) {
        continue;
      }

      const result = this.buildComponent(component);

      if (result.isLeft()) {
        summary.skipped.push({
          product: draft.text,
          component: `${component.code} - ${component.name}`,
          reason: result.value.message,
        });

        continue;
      }

      components.push(result.value);
    }

    if (components.length === 0) return;

    if (existing) {
      const added = existing.addComponents(components);

      if (added.isLeft()) {
        summary.skipped.push({
          product: draft.text,
          component: null,
          reason: added.value.message,
        });

        return;
      }

      await this.productsRepository.save(existing);
      summary.products_updated.push(existing.code);
    } else {
      const created = Product.create({
        code: draft.code,
        name: draft.name.slice(0, MAX_NAME),
        components,
      });

      if (created.isLeft()) {
        summary.skipped.push({
          product: draft.text,
          component: null,
          reason: created.value.message,
        });

        return;
      }

      await this.productsRepository.save(created.value);
      summary.products_created.push(created.value.code);
    }

    summary.components_added += components.length;
    summary.components_to_review += components.filter(
      (item) => item.needs_review,
    ).length;
  }
}
