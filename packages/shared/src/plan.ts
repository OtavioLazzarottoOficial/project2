import { firstWorkdayFrom, nextWorkday } from './week.ts';

/**
 * Plano diário por capacidade: distribui a fila, na ordem de execução, pelos
 * dias úteis (segunda a sexta) a partir de uma data. Cada dia tem
 * `horas × eficiência` de trabalho; o setup acontece inteiro no dia em que a
 * OP começa e a OP que não cabe continua no dia seguinte com o restante das peças.
 */

export interface Capacity {
  /** Horas de trabalho por dia (ex.: 8,8). */
  daily_hours: number;
  /** Produtividade considerada, de 0 a 1 (ex.: 0,8). */
  efficiency: number;
}

/** Segundos úteis por dia: 8,8 h × 80% = 25.344 s (7,04 h). */
export function dailyCapacitySeconds(capacity: Capacity): number {
  return Math.round(capacity.daily_hours * 3600 * capacity.efficiency);
}

export interface PlanItem {
  id: string;
  /** Setup que acontece nesta posição da fila (0 se repete o componente). */
  setup_seconds: number;
  piece_seconds: number;
  balance_qty: number;
}

export interface PlanSlice {
  id: string;
  quantity: number;
  setup_seconds: number;
  production_seconds: number;
  /** Primeiro dia da OP no plano. */
  starts: boolean;
  /** Último dia da OP no plano (termina neste dia). */
  finishes: boolean;
}

export interface PlanDay {
  date: string;
  capacity_seconds: number;
  used_seconds: number;
  slices: PlanSlice[];
}

export interface ProductionPlan {
  days: PlanDay[];
  /** Dia em que cada OP termina. */
  finish_by_id: Map<string, string>;
}

export function planProduction(
  items: PlanItem[],
  options: { start_date: string; capacity_seconds: number },
): ProductionPlan {
  const capacity = Math.max(1, options.capacity_seconds);
  const days: PlanDay[] = [];
  const finish_by_id = new Map<string, string>();
  let day: PlanDay = {
    date: firstWorkdayFrom(options.start_date),
    capacity_seconds: capacity,
    used_seconds: 0,
    slices: [],
  };

  days.push(day);

  const remaining = () => day.capacity_seconds - day.used_seconds;
  const advance = () => {
    day = {
      date: nextWorkday(day.date),
      capacity_seconds: capacity,
      used_seconds: 0,
      slices: [],
    };
    days.push(day);
  };

  for (const item of items) {
    let quantity = Math.max(0, item.balance_qty);
    let setup = Math.max(0, item.setup_seconds);
    let started = false;

    if (quantity === 0) {
      continue;
    }

    // O setup não é dividido: se não cabe no que sobra do dia, começa amanhã.
    if (setup > remaining() && day.used_seconds > 0) {
      advance();
    }

    while (quantity > 0) {
      const available = remaining() - setup;
      let fit =
        item.piece_seconds > 0
          ? Math.floor((available + 1e-9) / item.piece_seconds)
          : quantity;

      // Dia vazio sem espaço nem para uma peça: produz uma para não travar.
      if (fit <= 0 && day.used_seconds === 0) {
        fit = 1;
      }

      if (fit <= 0) {
        advance();
        continue;
      }

      const take = Math.min(fit, quantity);
      const production = Math.round(take * item.piece_seconds);

      quantity -= take;
      day.slices.push({
        id: item.id,
        quantity: take,
        setup_seconds: setup,
        production_seconds: production,
        starts: !started,
        finishes: quantity === 0,
      });
      day.used_seconds += setup + production;
      started = true;
      setup = 0;

      if (quantity > 0) {
        advance();
      }
    }

    finish_by_id.set(item.id, day.date);
  }

  if (day.slices.length === 0 && days.length > 1) {
    days.pop();
  }

  return { days, finish_by_id };
}
