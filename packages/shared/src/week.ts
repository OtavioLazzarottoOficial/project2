/**
 * Semana de produção: segunda a sexta, em datas de calendário "AAAA-MM-DD"
 * (sem fuso). Compartilhada entre backend (painel) e frontend (fila).
 */

export interface WeekRange {
  /** Segunda-feira. */
  start: string;
  /** Sexta-feira (último dia útil). */
  end: string;
  /**
   * Domingo: entregas de sábado ou domingo contam na semana da segunda
   * anterior. Use este limite para filtrar por data.
   */
  last_day: string;
}

const toIso = (date: Date) => date.toISOString().slice(0, 10);

function parse(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number);

  return new Date(Date.UTC(year, month - 1, day));
}

/** Soma dias a uma data de calendário. */
export function addDays(isoDate: string, days: number): string {
  const date = parse(isoDate);

  date.setUTCDate(date.getUTCDate() + days);

  return toIso(date);
}

/** 0 = domingo … 6 = sábado. */
export function weekday(isoDate: string): number {
  return parse(isoDate).getUTCDay();
}

/** Dia útil de produção: segunda a sexta. */
export function isWorkday(isoDate: string): boolean {
  const day = weekday(isoDate);

  return day >= 1 && day <= 5;
}

/** A própria data, se for dia útil; senão, a próxima segunda-feira. */
export function firstWorkdayFrom(isoDate: string): string {
  let date = isoDate;

  while (!isWorkday(date)) {
    date = addDays(date, 1);
  }

  return date;
}

/** Próximo dia útil depois da data. */
export function nextWorkday(isoDate: string): string {
  return firstWorkdayFrom(addDays(isoDate, 1));
}

/** Semana de produção (segunda a sexta) que contém a data. */
export function weekOf(isoDate: string): WeekRange {
  const day = weekday(isoDate);
  const start = addDays(isoDate, day === 0 ? -6 : 1 - day);

  return { start, end: addDays(start, 4), last_day: addDays(start, 6) };
}
