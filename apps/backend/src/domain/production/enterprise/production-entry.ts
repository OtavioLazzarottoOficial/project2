import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';

export interface ProductionEntryProps {
  order_id: UniqueEntityID;
  user_id: UniqueEntityID;
  quantity: number;
  created_at: Date;
}

/** Apontamento: quantidade produzida registrada por um usuário numa OP. */
export class ProductionEntry extends Entity<ProductionEntryProps> {
  get order_id() {
    return this.props.order_id;
  }

  get user_id() {
    return this.props.user_id;
  }

  get quantity() {
    return this.props.quantity;
  }

  get created_at() {
    return new Date(this.props.created_at);
  }

  /** A quantidade é validada pela OP (agregado) antes da criação. */
  static create(
    props: Optional<ProductionEntryProps, 'created_at'>,
    id?: UniqueEntityID,
  ) {
    return new ProductionEntry(
      { ...props, created_at: new Date(props.created_at ?? new Date()) },
      id,
    );
  }
}
