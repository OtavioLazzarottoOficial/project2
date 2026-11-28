import type { CalendarDate } from '../../domain/production/enterprise/object-values/calendar-date.ts';

/** "Hoje" no fuso da fábrica, como data de calendário AAAA-MM-DD. */
export function todayIn(timeZone: string, now = new Date()): CalendarDate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Diferença (ms) entre o relógio do fuso e o UTC naquele instante. */
function offsetMs(timeZone: string, instant: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
      .formatToParts(instant)
      .map((part) => [part.type, Number(part.value)]),
  );

  return (
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ) -
    (instant - (instant % 1000))
  );
}

/** Instante da meia-noite da data no fuso informado. */
function startOfDayIn(timeZone: string, date: CalendarDate) {
  const [year, month, day] = date.split('-').map(Number);
  const guess = Date.UTC(year, month - 1, day);
  const first = guess - offsetMs(timeZone, guess);

  // Recalcula no instante encontrado (horário de verão muda o deslocamento).
  return new Date(guess - offsetMs(timeZone, first));
}

/** Início e fim (exclusivo) do dia no fuso da fábrica. */
export function dayRangeIn(timeZone: string, date: CalendarDate) {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1))
    .toISOString()
    .slice(0, 10);

  return {
    from: startOfDayIn(timeZone, date),
    to: startOfDayIn(timeZone, next),
  };
}
