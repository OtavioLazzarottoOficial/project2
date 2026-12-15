import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { DimensionsObjectValue } from '../../../../domain/production/enterprise/object-values/dimensions-object-value.ts';
import type { ProductionEntry } from '../../../../domain/production/enterprise/production-entry.ts';
import { ProductionOrder } from '../../../../domain/production/enterprise/production-order.ts';
import { InvalidPersistedDataError } from '../../../errors/invalid-persisted-data-error.ts';
import type {
  ProductionEntry as PrismaProductionEntry,
  ProductionOrder as PrismaProductionOrder,
} from '../generated/client.ts';
import {
  calendarDateToDomain,
  calendarDateToPrisma,
} from './calendar-date-mapper.ts';

export class PrismaProductionOrderMapper {
  static toDomain(raw: PrismaProductionOrder): ProductionOrder {
    const dimensions = DimensionsObjectValue.create({
      length_mm: raw.length_mm,
      width_mm: raw.width_mm,
      thickness_mm: raw.thickness_mm,
    });

    if (dimensions.isLeft()) {
      throw new InvalidPersistedDataError('OP', raw.id, 'dimensões');
    }

    const result = ProductionOrder.create(
      {
        number: raw.number,
        machine_id: new UniqueEntityID(raw.machine_id),
        product: raw.product,
        schedule_date: calendarDateToDomain(raw.schedule_date),
        lot: raw.lot,
        component: raw.component,
        dimensions: dimensions.value,
        informed_area_m2: raw.informed_area_m2,
        gauge: raw.gauge,
        due_date: calendarDateToDomain(raw.due_date),
        required_qty: raw.required_qty,
        produced_qty: raw.produced_qty,
        previous_activity_qty: raw.previous_activity_qty,
        pieces_per_cycle: raw.pieces_per_cycle,
        setup_seconds: raw.setup_seconds,
        piece_seconds: raw.piece_seconds,
        sequence: raw.sequence,
        imported_file_id: raw.imported_file_id
          ? new UniqueEntityID(raw.imported_file_id)
          : null,
        original_machine_id: raw.original_machine_id
          ? new UniqueEntityID(raw.original_machine_id)
          : null,
        planned_date: raw.planned_date
          ? calendarDateToDomain(raw.planned_date)
          : null,
        on_hold: raw.on_hold,
        times_overridden: raw.times_overridden,
        created_at: raw.created_at,
        updated_at: raw.updated_at,
      },
      new UniqueEntityID(raw.id),
    );

    if (result.isLeft()) {
      throw new InvalidPersistedDataError('OP', raw.id, result.value.field);
    }

    return result.value;
  }

  static toPrisma(order: ProductionOrder): PrismaProductionOrder {
    return {
      id: order.id.toString(),
      number: order.number,
      machine_id: order.machine_id.toString(),
      product: order.product,
      schedule_date: calendarDateToPrisma(order.schedule_date),
      lot: order.lot,
      component: order.component,
      length_mm: order.dimensions.length_mm,
      width_mm: order.dimensions.width_mm,
      thickness_mm: order.dimensions.thickness_mm,
      informed_area_m2: order.informed_area_m2,
      gauge: order.gauge,
      due_date: calendarDateToPrisma(order.due_date),
      required_qty: order.required_qty,
      produced_qty: order.produced_qty,
      previous_activity_qty: order.previous_activity_qty,
      pieces_per_cycle: order.pieces_per_cycle,
      setup_seconds: order.setup_seconds,
      piece_seconds: order.piece_seconds,
      sequence: order.sequence,
      imported_file_id: order.imported_file_id?.toString() ?? null,
      original_machine_id: order.original_machine_id?.toString() ?? null,
      planned_date: order.planned_date
        ? calendarDateToPrisma(order.planned_date)
        : null,
      on_hold: order.on_hold,
      times_overridden: order.times_overridden,
      created_at: order.created_at,
      updated_at: order.updated_at,
    };
  }

  static entryToPrisma(entry: ProductionEntry): PrismaProductionEntry {
    return {
      id: entry.id.toString(),
      order_id: entry.order_id.toString(),
      user_id: entry.user_id.toString(),
      quantity: entry.quantity,
      created_at: entry.created_at,
    };
  }
}
