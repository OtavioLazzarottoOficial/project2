import type { QueueOrder } from '@/features/production/production-api'

/** OP da fila para testes: 10 peças, 2 realizadas, 60 s de setup, 19,5 s por peça. */
export function makeQueueOrder(
  number: string,
  due_date: string,
  overrides: Partial<QueueOrder> = {},
): QueueOrder {
  return {
    id: number,
    number,
    machine_id: 'm1',
    original_machine_id: null,
    planned_date: null,
    on_hold: false,
    times_overridden: false,
    manual: false,
    product: 'Produto',
    schedule_date: '2026-11-01',
    lot: '1',
    component: '1 - Comp',
    component_code: '1',
    dimensions: '100 x 10 x 10 mm',
    area_m2: 1.25,
    gauge: null,
    due_date,
    required_qty: 10,
    produced_qty: 2,
    balance_qty: 8,
    previous_activity_qty: 10,
    previous_activity_status: 'LIBERADA',
    pieces_per_cycle: 1,
    setup_seconds: 60,
    piece_seconds: 19.5,
    production_seconds: 156,
    sequence: 0,
    late: false,
    completed: false,
    effective_setup_seconds: 60,
    ...overrides,
  }
}
