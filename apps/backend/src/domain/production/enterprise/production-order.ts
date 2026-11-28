import { left, right, type Either } from '../../../core/either.ts';
import { AggregateRoot } from '../../../core/entities/aggregate-root.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';
import {
  InvalidProductionOrderError,
  type ProductionOrderField,
} from './errors/invalid-production-order-error.ts';
import { InvalidProductionQuantityError } from './errors/invalid-production-quantity-error.ts';
import {
  isCalendarDate,
  type CalendarDate,
} from './object-values/calendar-date.ts';
import type { DimensionsObjectValue } from './object-values/dimensions-object-value.ts';
import { ProductionEntry } from './production-entry.ts';

export type PreviousActivityStatus = 'LIBERADA' | 'PARCIAL' | 'BLOQUEADA';

/** Dados de planejamento vindos do ERP (atualizáveis por reimportação). */
export interface ProductionOrderPlanning {
  machine_id: UniqueEntityID;
  product: string;
  schedule_date: CalendarDate;
  lot: string;
  component: string;
  dimensions: DimensionsObjectValue;
  informed_area_m2: number | null;
  gauge: string | null;
  due_date: CalendarDate;
  required_qty: number;
  previous_activity_qty: number;
  pieces_per_cycle: number;
  setup_seconds: number;
  piece_seconds: number;
}

export interface ProductionOrderProps extends ProductionOrderPlanning {
  number: string;
  produced_qty: number;
  sequence: number;
  /** Último arquivo importado que trouxe ou atualizou a OP. */
  imported_file_id: UniqueEntityID | null;
  created_at: Date;
  updated_at: Date | null;
}

type ValidatedFields = Omit<
  ProductionOrderProps,
  'created_at' | 'updated_at' | 'machine_id' | 'imported_file_id'
>;

/** Ordem de produção de um componente para um lote, executada numa máquina. */
export class ProductionOrder extends AggregateRoot<ProductionOrderProps> {
  private newEntries: ProductionEntry[] = [];

  get number() {
    return this.props.number;
  }

  get machine_id() {
    return this.props.machine_id;
  }

  get product() {
    return this.props.product;
  }

  get schedule_date() {
    return this.props.schedule_date;
  }

  get lot() {
    return this.props.lot;
  }

  get component() {
    return this.props.component;
  }

  /** Código do componente: texto antes do primeiro " - " (ex.: "734224"). */
  get component_code() {
    const separator = this.props.component.indexOf(' - ');

    return separator === -1
      ? this.props.component.trim()
      : this.props.component.slice(0, separator).trim();
  }

  get dimensions() {
    return this.props.dimensions;
  }

  get gauge() {
    return this.props.gauge;
  }

  get due_date() {
    return this.props.due_date;
  }

  get required_qty() {
    return this.props.required_qty;
  }

  get produced_qty() {
    return this.props.produced_qty;
  }

  get balance_qty() {
    return this.props.required_qty - this.props.produced_qty;
  }

  get previous_activity_qty() {
    return this.props.previous_activity_qty;
  }

  get pieces_per_cycle() {
    return this.props.pieces_per_cycle;
  }

  get setup_seconds() {
    return this.props.setup_seconds;
  }

  get piece_seconds() {
    return this.props.piece_seconds;
  }

  get sequence() {
    return this.props.sequence;
  }

  get imported_file_id() {
    return this.props.imported_file_id;
  }

  /** Vincula a OP ao arquivo importado que a trouxe ou atualizou. */
  attachToImportedFile(file_id: UniqueEntityID) {
    this.props.imported_file_id = file_id;
  }

  get created_at() {
    return new Date(this.props.created_at);
  }

  get updated_at() {
    return this.props.updated_at ? new Date(this.props.updated_at) : null;
  }

  get is_completed() {
    return this.balance_qty <= 0;
  }

  /** m² informado pelo ERP (coluna opcional `m2` do CSV). */
  get informed_area_m2() {
    return this.props.informed_area_m2;
  }

  /** m² do ERP quando informado; senão C × L × Nec (RN-012). */
  get area_m2() {
    return (
      this.props.informed_area_m2 ??
      this.props.dimensions.face_area_m2 * this.props.required_qty
    );
  }

  /** T. Produção restante = Saldo × T. para 1 PC (RN-013). */
  get production_seconds() {
    return Math.round(this.balance_qty * this.props.piece_seconds);
  }

  volumeM3(quantity: number) {
    return this.props.dimensions.volume_m3 * quantity;
  }

  /** Atrasada quando a entrega é anterior à data de referência e há saldo (RN-008). */
  isLate(reference_date: CalendarDate) {
    return !this.is_completed && this.props.due_date < reference_date;
  }

  /** RN-009: compara as peças da atividade anterior com o saldo a produzir. */
  get previous_activity_status(): PreviousActivityStatus {
    if (
      this.is_completed ||
      this.props.previous_activity_qty >= this.balance_qty
    ) {
      return 'LIBERADA';
    }

    if (this.props.previous_activity_qty > 0) {
      return 'PARCIAL';
    }

    return 'BLOQUEADA';
  }

  /** Apontamentos registrados nesta instância e ainda não persistidos. */
  pullNewEntries() {
    const entries = this.newEntries;

    this.newEntries = [];

    return entries;
  }

  registerProduction(
    quantity: number,
    user_id: UniqueEntityID,
  ): Either<InvalidProductionQuantityError, ProductionEntry> {
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      return left(
        new InvalidProductionQuantityError(
          'A quantidade deve ser um número inteiro maior que zero.',
        ),
      );
    }

    if (quantity > this.balance_qty) {
      return left(
        new InvalidProductionQuantityError(
          `A quantidade (${quantity}) é maior que o saldo da OP (${this.balance_qty}).`,
        ),
      );
    }

    const entry = ProductionEntry.create({
      order_id: this.id,
      user_id,
      quantity,
    });

    this.props.produced_qty += quantity;
    this.newEntries.push(entry);
    this.touch();

    return right(entry);
  }

  /**
   * Reimportação (RN-001/RN-002): atualiza o planejamento e mantém o maior
   * realizado entre o sistema e o ERP.
   */
  updatePlanning(
    planning: ProductionOrderPlanning,
    erp_produced_qty: number,
  ): Either<InvalidProductionOrderError, null> {
    const produced_qty = Math.max(this.props.produced_qty, erp_produced_qty);
    const candidate = { ...this.props, ...planning, produced_qty };
    const validation = ProductionOrder.validate(candidate);

    if (validation.isLeft()) {
      return validation;
    }

    if (!planning.machine_id.equals(this.props.machine_id)) {
      this.props.sequence = 0;
    }

    Object.assign(this.props, planning, { produced_qty });
    this.props.product = planning.product.trim();
    this.props.lot = planning.lot.trim();
    this.props.component = planning.component.trim();
    this.touch();

    return right(null);
  }

  /** Posição na fila da máquina (1 = próxima). 0 = ainda não posicionada. */
  placeAt(sequence: number) {
    if (this.props.sequence === sequence) {
      return;
    }

    this.props.sequence = sequence;
    this.touch();
  }

  private touch() {
    this.props.updated_at = new Date();
  }

  static create(
    props: Optional<
      ProductionOrderProps,
      | 'created_at'
      | 'updated_at'
      | 'produced_qty'
      | 'sequence'
      | 'informed_area_m2'
      | 'imported_file_id'
    >,
    id?: UniqueEntityID,
  ): Either<InvalidProductionOrderError, ProductionOrder> {
    const full: ProductionOrderProps = {
      ...props,
      number: props.number.trim(),
      product: props.product.trim(),
      lot: props.lot.trim(),
      component: props.component.trim(),
      gauge: props.gauge?.trim() || null,
      informed_area_m2: props.informed_area_m2 ?? null,
      produced_qty: props.produced_qty ?? 0,
      sequence: props.sequence ?? 0,
      imported_file_id: props.imported_file_id ?? null,
      created_at: new Date(props.created_at ?? new Date()),
      updated_at: props.updated_at ? new Date(props.updated_at) : null,
    };

    const validation = ProductionOrder.validate(full);

    if (validation.isLeft()) {
      return left(validation.value);
    }

    return right(new ProductionOrder(full, id));
  }

  private static validate(
    props: ValidatedFields,
  ): Either<InvalidProductionOrderError, null> {
    const fail = (field: ProductionOrderField, message: string) =>
      left<InvalidProductionOrderError, null>(
        new InvalidProductionOrderError(field, message),
      );

    if (!props.number.trim()) {
      return fail('number', 'O número da OP é obrigatório.');
    }

    if (!props.product.trim()) {
      return fail('product', 'O produto é obrigatório.');
    }

    if (!isCalendarDate(props.schedule_date)) {
      return fail('schedule_date', 'A data de programação é inválida.');
    }

    if (!props.lot.trim()) {
      return fail('lot', 'O lote é obrigatório.');
    }

    if (!props.component.trim()) {
      return fail('component', 'O componente é obrigatório.');
    }

    if (!isCalendarDate(props.due_date)) {
      return fail('due_date', 'A data de entrega é inválida.');
    }

    if (!Number.isSafeInteger(props.required_qty) || props.required_qty <= 0) {
      return fail(
        'required_qty',
        'A quantidade necessária deve ser um inteiro maior que zero.',
      );
    }

    if (!Number.isSafeInteger(props.produced_qty) || props.produced_qty < 0) {
      return fail(
        'produced_qty',
        'A quantidade realizada deve ser um inteiro maior ou igual a zero.',
      );
    }

    if (props.produced_qty > props.required_qty) {
      return fail(
        'produced_qty',
        `A quantidade realizada (${props.produced_qty}) não pode ser maior que a necessária (${props.required_qty}).`,
      );
    }

    if (
      props.informed_area_m2 !== null &&
      (!Number.isFinite(props.informed_area_m2) || props.informed_area_m2 < 0)
    ) {
      return fail('dimensions', 'O m² informado é inválido.');
    }

    if (
      !Number.isSafeInteger(props.previous_activity_qty) ||
      props.previous_activity_qty < 0
    ) {
      return fail(
        'previous_activity_qty',
        'A atividade anterior deve ser um inteiro maior ou igual a zero.',
      );
    }

    if (
      !Number.isSafeInteger(props.pieces_per_cycle) ||
      props.pieces_per_cycle < 1
    ) {
      return fail(
        'pieces_per_cycle',
        'Peças por ciclo deve ser um inteiro maior ou igual a 1.',
      );
    }

    if (!Number.isFinite(props.setup_seconds) || props.setup_seconds < 0) {
      return fail('setup_seconds', 'O tempo de setup é inválido.');
    }

    if (!Number.isFinite(props.piece_seconds) || props.piece_seconds < 0) {
      return fail('piece_seconds', 'O tempo por peça é inválido.');
    }

    return right(null);
  }
}
