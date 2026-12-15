import { left, right, type Either } from '../../../core/either.ts';
import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import { InvalidProductError } from './errors/invalid-product-error.ts';
import { DimensionsObjectValue } from './object-values/dimensions-object-value.ts';

/** Dados digitados pelo PCP para uma peça do produto. */
export interface ProductComponentInput {
  /** Código da peça (ex.: "734224"). */
  component_code: string;
  /** Descrição da peça (ex.: "Travessa Frontal"). */
  component: string;
  length_mm: number;
  width_mm: number;
  thickness_mm: number;
  /**
   * Peças desta por unidade do produto (ex.: 4 pés por cama). `null` quando
   * a peça veio da importação e a quantidade ainda não é conhecida.
   */
  quantity_per_product: number | null;
  /** Bitola/matéria-prima (ex.: "Ripa de 42x42 mm"). */
  gauge: string | null;
  machine_id: UniqueEntityID;
  setup_seconds: number;
  /** Tempo para fazer uma peça (T. para 1 PC). */
  piece_seconds: number;
  pieces_per_cycle: number;
  /**
   * Motivo para o PCP conferir a peça (ex.: tempos diferentes entre OPs).
   * Preenchido pelo cadastro automático da importação.
   */
  review_note?: string | null;
}

export interface ProductComponentProps extends Omit<
  ProductComponentInput,
  'length_mm' | 'width_mm' | 'thickness_mm' | 'review_note'
> {
  dimensions: DimensionsObjectValue;
  review_note: string | null;
}

/**
 * Peça que compõe um produto, com a máquina em que é feita e os tempos de
 * setup e de peça. Uma peça que passa por duas máquinas tem uma linha por
 * máquina.
 */
export class ProductComponent extends Entity<ProductComponentProps> {
  get component_code() {
    return this.props.component_code;
  }

  get component() {
    return this.props.component;
  }

  get dimensions() {
    return this.props.dimensions;
  }

  get quantity_per_product() {
    return this.props.quantity_per_product;
  }

  get review_note() {
    return this.props.review_note;
  }

  /** Falta a quantidade por produto ou há um aviso para o PCP conferir. */
  get needs_review() {
    return (
      this.props.quantity_per_product === null ||
      this.props.review_note !== null
    );
  }

  get gauge() {
    return this.props.gauge;
  }

  get machine_id() {
    return this.props.machine_id;
  }

  get setup_seconds() {
    return this.props.setup_seconds;
  }

  get piece_seconds() {
    return this.props.piece_seconds;
  }

  get pieces_per_cycle() {
    return this.props.pieces_per_cycle;
  }

  /**
   * Preenche a quantidade por produto que ainda não era conhecida. Não
   * sobrescreve uma quantidade já cadastrada.
   */
  fillQuantityPerProduct(quantity: number) {
    if (
      this.props.quantity_per_product !== null ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1
    ) {
      return false;
    }

    this.props.quantity_per_product = quantity;

    return true;
  }

  /**
   * Tempo de máquina para as peças de `units` produtos (setup + peças).
   * `null` enquanto a quantidade por produto não for conhecida.
   */
  machineSecondsFor(units: number) {
    if (this.props.quantity_per_product === null) return null;

    return (
      this.props.setup_seconds +
      this.props.piece_seconds * this.props.quantity_per_product * units
    );
  }

  static create(
    input: ProductComponentInput,
    id?: UniqueEntityID,
  ): Either<InvalidProductError, ProductComponent> {
    const component_code = input.component_code.trim();
    const component = input.component.trim();

    if (!component_code) {
      return left(new InvalidProductError('Informe o código da peça.'));
    }

    if (!component) {
      return left(
        new InvalidProductError(
          `Informe a descrição da peça ${component_code}.`,
        ),
      );
    }

    const dimensions = DimensionsObjectValue.create({
      length_mm: input.length_mm,
      width_mm: input.width_mm,
      thickness_mm: input.thickness_mm,
    });

    if (dimensions.isLeft()) {
      return left(
        new InvalidProductError(
          `As dimensões da peça ${component_code} devem ser maiores que zero.`,
        ),
      );
    }

    if (
      input.quantity_per_product !== null &&
      (!Number.isSafeInteger(input.quantity_per_product) ||
        input.quantity_per_product < 1)
    ) {
      return left(
        new InvalidProductError(
          `A quantidade por produto da peça ${component_code} deve ser um inteiro maior ou igual a 1.`,
        ),
      );
    }

    if (!Number.isFinite(input.setup_seconds) || input.setup_seconds < 0) {
      return left(
        new InvalidProductError(
          `O tempo de setup da peça ${component_code} é inválido.`,
        ),
      );
    }

    if (!Number.isFinite(input.piece_seconds) || input.piece_seconds <= 0) {
      return left(
        new InvalidProductError(
          `O tempo por peça da peça ${component_code} deve ser maior que zero.`,
        ),
      );
    }

    if (
      !Number.isSafeInteger(input.pieces_per_cycle) ||
      input.pieces_per_cycle < 1
    ) {
      return left(
        new InvalidProductError(
          `Peças por ciclo da peça ${component_code} deve ser um inteiro maior ou igual a 1.`,
        ),
      );
    }

    return right(
      new ProductComponent(
        {
          component_code,
          component,
          dimensions: dimensions.value,
          quantity_per_product: input.quantity_per_product,
          gauge: input.gauge?.trim() || null,
          machine_id: input.machine_id,
          setup_seconds: input.setup_seconds,
          piece_seconds: input.piece_seconds,
          pieces_per_cycle: input.pieces_per_cycle,
          review_note: input.review_note?.trim() || null,
        },
        id,
      ),
    );
  }
}
