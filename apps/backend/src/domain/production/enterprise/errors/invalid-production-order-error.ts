import type { UseCaseError } from '../../../../core/error/use-case-error.ts';

export type ProductionOrderField =
  | 'number'
  | 'product'
  | 'schedule_date'
  | 'lot'
  | 'component'
  | 'dimensions'
  | 'due_date'
  | 'required_qty'
  | 'produced_qty'
  | 'previous_activity_qty'
  | 'pieces_per_cycle'
  | 'setup_seconds'
  | 'piece_seconds';

export class InvalidProductionOrderError extends Error implements UseCaseError {
  constructor(
    public readonly field: ProductionOrderField,
    message: string,
  ) {
    super(message);
    this.name = 'InvalidProductionOrderError';
  }
}
