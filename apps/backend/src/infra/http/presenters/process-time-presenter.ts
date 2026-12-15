import type { ProcessTime } from '../../../domain/production/enterprise/process-time.ts';

export class ProcessTimePresenter {
  static toHTTP(time: ProcessTime) {
    return {
      id: time.id.toString(),
      machine_id: time.machine_id.toString(),
      component_code: time.component_code,
      component: time.component,
      setup_seconds: time.setup_seconds,
      cycle_seconds: time.cycle_seconds,
      pieces_per_cycle: time.pieces_per_cycle,
      piece_seconds: Math.round(time.piece_seconds * 10_000) / 10_000,
      source: time.source,
      notes: time.notes,
      updated_at: (time.updated_at ?? time.created_at).toISOString(),
    };
  }
}
