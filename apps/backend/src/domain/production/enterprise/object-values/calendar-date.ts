/**
 * Datas de calendário (sem horário nem fuso) são representadas como texto
 * ISO "AAAA-MM-DD". Esse formato é comparável lexicograficamente.
 */
export type CalendarDate = string;

const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const BRAZILIAN_PATTERN = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/;

function isRealDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isCalendarDate(value: string): value is CalendarDate {
  const match = ISO_PATTERN.exec(value);

  if (!match) {
    return false;
  }

  return isRealDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

/** Converte "dd/mm/aaaa" para "aaaa-mm-dd"; retorna null se inválida. */
export function parseBrazilianDate(value: string): CalendarDate | null {
  const match = BRAZILIAN_PATTERN.exec(value);

  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (!isRealDate(year, month, day)) {
    return null;
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
