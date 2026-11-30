import { addDays, firstWorkdayFrom, isWorkday, nextWorkday } from "./week.ts";

/**
 * Plano diário por capacidade: distribui a fila, na ordem de execução, pelos
 * dias úteis (segunda a sexta) a partir de uma data. Cada dia tem
 * `horas × eficiência` de trabalho; o setup acontece inteiro no dia em que a
 * OP começa e a OP que não cabe continua no dia seguinte com o restante das peças.
 *
 * Com `due_date`, a OP é planejada para o dia da entrega (como no Mapa de
 * Sequenciamento do ERP) e só é adiantada para os dias anteriores quando a
 * carga não cabe no dia; dias sem entrega ficam livres. Sem `due_date`, a fila
 * é feita o quanto antes.
 *
 * Com `fixed`, a data é o dia escolhido pelo PCP: a OP começa exatamente nesse
 * dia (nunca antes) e entra antes das outras; se não couber, continua nos dias
 * seguintes. As OPs que já estavam no dia são empurradas para os dias
 * seguintes (nunca puxadas para antes).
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
  /** Data de entrega ("aaaa-mm-dd"): planeja a OP o mais perto dela possível. */
  due_date?: string;
  /** `due_date` é o dia escolhido pelo PCP: começa nele, nem antes nem depois. */
  fixed?: boolean;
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

/** Último dia útil até a data (entrega no sábado ou domingo → sexta). */
function lastWorkdayUntil(isoDate: string): string {
  let date = isoDate;

  while (!isWorkday(date)) {
    date = addDays(date, -1);
  }

  return date;
}

function previousWorkday(isoDate: string): string {
  return lastWorkdayUntil(addDays(isoDate, -1));
}

/** Dia em que a OP deveria sair: o último dia útil até a entrega (nunca antes de `start`). */
function targetDay(item: PlanItem, start: string) {
  if (!item.due_date) return start;

  const due = lastWorkdayUntil(item.due_date);

  return due < start ? start : due;
}

/**
 * Com datas de entrega, o dia manda: as OPs ficam na ordem do dia de entrega e
 * a ordem da fila vale dentro do mesmo dia. Sem datas, vale a fila.
 */
function orderByTarget(items: PlanItem[], start: string) {
  if (!items.some((item) => item.due_date)) return items;

  return items
    .map((item, index) => ({ item, index, target: targetDay(item, start) }))
    .sort((a, b) => a.target.localeCompare(b.target) || a.index - b.index)
    .map(({ item }) => item);
}

/**
 * Dia mais cedo em que cada OP precisa começar para que a fila termine cada
 * OP até a entrega: percorre a fila de trás para frente, enchendo os dias a
 * partir do dia da entrega. Se nem começando hoje dá tempo, a OP (e as de
 * antes dela na fila) começam no primeiro dia.
 */
const workOf = (item: PlanItem) =>
  Math.max(0, item.setup_seconds) +
  Math.max(0, item.balance_qty) * Math.max(0, item.piece_seconds);

function releaseDays(items: PlanItem[], start: string, capacity: number) {
  const release = new Map<PlanItem, string>();
  let cursor: string | null = null;
  let free = capacity;

  for (const item of items) {
    // Dia escolhido pelo PCP: começa nele. Ela não puxa as outras para dias
    // antes: no plano entra primeiro no dia e empurra as outras para frente.
    if (item.fixed && item.due_date) release.set(item, targetDay(item, start));
  }

  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index];

    if (!item.due_date || item.fixed || item.balance_qty <= 0) continue;

    const target = targetDay(item, start);

    if (cursor === null || target < cursor) {
      cursor = target;
      free = capacity;
    }

    let work = workOf(item);

    while (work > free && cursor > start) {
      work -= free;
      cursor = previousWorkday(cursor);
      free = capacity;
    }

    if (work > free) {
      // Não cabe nem começando no primeiro dia: daqui para trás, o quanto antes.
      for (let earlier = index; earlier >= 0; earlier--) {
        if (!items[earlier].fixed) release.set(items[earlier], start);
      }

      break;
    }

    free -= work;
    release.set(item, cursor);
  }

  return release;
}

export function planProduction(
  items: PlanItem[],
  options: { start_date: string; capacity_seconds: number },
): ProductionPlan {
  const capacity = Math.max(1, options.capacity_seconds);
  const days: PlanDay[] = [];
  const finish_by_id = new Map<string, string>();
  const start = firstWorkdayFrom(options.start_date);
  const byTarget = orderByTarget(items, start);
  const release = releaseDays(byTarget, start, capacity);
  // Ordem pelo dia de começar: a OP com dia fixo entra no dia dela e as outras
  // continuam enchendo os dias antes. Sem dia fixo, é a mesma ordem por entrega.
  const ordered = byTarget.some((item) => item.fixed)
    ? byTarget
        .map((item, index) => ({
          item,
          index,
          target: targetDay(item, start),
          release: release.get(item) ?? start,
        }))
        .sort(
          (a, b) =>
            a.release.localeCompare(b.release) ||
            a.target.localeCompare(b.target) ||
            a.index - b.index,
        )
        .map(({ item }) => item)
    : byTarget;
  let day: PlanDay = {
    date: start,
    capacity_seconds: capacity,
    used_seconds: 0,
    slices: [],
  };

  days.push(day);

  const remaining = () => day.capacity_seconds - day.used_seconds;
  // OPs com dia fixo entram primeiro no dia delas, antes das outras (mesmo de
  // uma OP que começou antes e continuaria nesse dia).
  const fixedQueue = ordered.filter((item) => item.fixed && release.has(item));
  const flexible = ordered.filter((item) => !(item.fixed && release.has(item)));
  let placingFixed = false;

  const flushFixed = () => {
    if (placingFixed) return;

    placingFixed = true;

    while (
      fixedQueue.length > 0 &&
      (release.get(fixedQueue[0]) ?? start) <= day.date
    ) {
      place(fixedQueue.shift() as PlanItem);
    }

    placingFixed = false;
  };

  const advance = () => {
    day = {
      date: nextWorkday(day.date),
      capacity_seconds: capacity,
      used_seconds: 0,
      slices: [],
    };
    days.push(day);
    flushFixed();
  };

  function place(item: PlanItem) {
    let quantity = Math.max(0, item.balance_qty);
    let setup = Math.max(0, item.setup_seconds);
    let started = false;

    if (quantity === 0) {
      return;
    }

    // Planejada pela entrega (ou dia fixo): os dias antes de começar ficam livres.
    const releaseDay = release.get(item);

    while (releaseDay && day.date < releaseDay) {
      advance();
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

  for (const item of flexible) {
    flushFixed();
    place(item);
  }

  // Dias fixos depois da última OP da fila.
  placingFixed = true;

  while (fixedQueue.length > 0) {
    place(fixedQueue.shift() as PlanItem);
  }

  placingFixed = false;

  if (day.slices.length === 0 && days.length > 1) {
    days.pop();
  }

  return { days, finish_by_id };
}
