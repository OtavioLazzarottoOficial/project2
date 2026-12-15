import { Entity } from '../../../core/entities/entity.ts';
import type { UniqueEntityID } from '../../../core/entities/unique-entity-id.ts';
import type { Optional } from '../../../core/types/optional.ts';

export interface LotConfirmationProps {
  line: string;
  lot: string;
  confirmed_by: UniqueEntityID;
  confirmed_at: Date;
}

/**
 * "Ok" do PCP para um lote da planilha (linha + lote): a usinagem dele está
 * certa, mesmo que o sequenciamento ainda mostre saldo.
 */
export class LotConfirmation extends Entity<LotConfirmationProps> {
  get line() {
    return this.props.line;
  }

  get lot() {
    return this.props.lot;
  }

  get confirmed_by() {
    return this.props.confirmed_by;
  }

  get confirmed_at() {
    return new Date(this.props.confirmed_at);
  }

  static create(
    props: Optional<LotConfirmationProps, 'confirmed_at'>,
    id?: UniqueEntityID,
  ) {
    return new LotConfirmation(
      {
        ...props,
        line: props.line.trim(),
        lot: props.lot.trim(),
        confirmed_at: new Date(props.confirmed_at ?? new Date()),
      },
      id,
    );
  }
}
