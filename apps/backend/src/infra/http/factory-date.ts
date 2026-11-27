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
