import type { CalendarDate } from '../../../../domain/production/enterprise/object-values/calendar-date.ts';

/** Colunas @db.Date chegam como Date à meia-noite UTC. */
export function calendarDateToDomain(date: Date): CalendarDate {
  return date.toISOString().slice(0, 10);
}

export function calendarDateToPrisma(date: CalendarDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
