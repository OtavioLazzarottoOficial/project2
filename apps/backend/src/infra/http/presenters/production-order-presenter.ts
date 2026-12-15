import type { CalendarDate } from '../../../domain/production/enterprise/object-values/calendar-date.ts';
import type { ProductionOrder } from '../../../domain/production/enterprise/production-order.ts';
import { effectiveSetupSeconds } from '../../../domain/production/enterprise/services/sequence-orders.ts';

/** Arredonda para evitar ruído de ponto flutuante no JSON. */
const round = (value: number, digits = 4) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

export class ProductionOrderPresenter {
  static toHTTP(order: ProductionOrder, reference_date: CalendarDate) {
    return {
      id: order.id.toString(),
      number: order.number,
      machine_id: order.machine_id.toString(),
      /** Máquina do ERP quando o PCP moveu a OP; senão null. */
      original_machine_id: order.original_machine_id?.toString() ?? null,
      /** Dia escolhido pelo PCP para fazer a OP; null = pela entrega. */
      planned_date: order.planned_date,
      /** No card "Para reorganizar" (fora dos dias do plano). */
      on_hold: order.on_hold,
      /** Tempos ajustados pelo PCP (não vêm mais do ERP). */
      times_overridden: order.times_overridden,
      /** OP digitada na mão (não veio de PDF/CSV). */
      manual: order.imported_file_id === null,
      product: order.product,
      schedule_date: order.schedule_date,
      lot: order.lot,
      component: order.component,
      component_code: order.component_code,
      dimensions: order.dimensions.toString(),
      area_m2: round(order.area_m2),
      gauge: order.gauge,
      due_date: order.due_date,
      required_qty: order.required_qty,
      produced_qty: order.produced_qty,
      balance_qty: order.balance_qty,
      previous_activity_qty: order.previous_activity_qty,
      previous_activity_status: order.previous_activity_status,
      pieces_per_cycle: order.pieces_per_cycle,
      setup_seconds: order.setup_seconds,
      piece_seconds: order.piece_seconds,
      production_seconds: order.production_seconds,
      sequence: order.sequence,
      late: order.isLate(reference_date),
      completed: order.is_completed,
    };
  }

  /** Fila: inclui o setup efetivo (RN-014), que depende da OP anterior. */
  static queueToHTTP(queue: ProductionOrder[], reference_date: CalendarDate) {
    const setups = effectiveSetupSeconds(queue);

    return queue.map((order, index) => ({
      ...ProductionOrderPresenter.toHTTP(order, reference_date),
      effective_setup_seconds: setups[index],
    }));
  }
}
