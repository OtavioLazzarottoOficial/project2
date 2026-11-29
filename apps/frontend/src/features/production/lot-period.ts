/**
 * Filtro da conferência de lotes por período da data Usi: mês ("aaaa-mm") e
 * semana dentro do mês (segunda a domingo, recortada nos limites do mês).
 */

export interface MonthWeek {
  /** Primeiro dia da semana dentro do mês ("aaaa-mm-dd"). */
  start: string
  /** Último dia da semana dentro do mês. */
  end: string
  /** 1 = semana que contém o dia 1. */
  index: number
}

const DAY_MS = 86_400_000
const toIso = (time: number) => new Date(time).toISOString().slice(0, 10)

export const monthOf = (date: string) => date.slice(0, 7)

/** "2026-12" → "Dezembro de 2026". */
export function monthLabel(month: string) {
  const label = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`))

  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** Meses com pelo menos uma data, do mais antigo ao mais recente. */
export function listMonths(dates: Array<string | null>) {
  const counts = new Map<string, number>()

  for (const date of dates) {
    if (date) counts.set(monthOf(date), (counts.get(monthOf(date)) ?? 0) + 1)
  }

  return [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count }))
}

/** Semanas (segunda a domingo) do mês, recortadas no primeiro e no último dia. */
export function weeksOfMonth(month: string): MonthWeek[] {
  const [year, monthNumber] = month.split('-').map(Number)
  const first = Date.UTC(year, monthNumber - 1, 1)
  const last = Date.UTC(year, monthNumber, 0)
  const weeks: MonthWeek[] = []
  let start = first

  while (start <= last) {
    const weekday = (new Date(start).getUTCDay() + 6) % 7 // 0 = segunda
    const end = Math.min(start + (6 - weekday) * DAY_MS, last)

    weeks.push({ start: toIso(start), end: toIso(end), index: weeks.length + 1 })
    start = end + DAY_MS
  }

  return weeks
}

export function inPeriod(date: string | null, month: string | null, week: MonthWeek | null) {
  if (!month) return true
  if (!date || monthOf(date) !== month) return false

  return !week || (date >= week.start && date <= week.end)
}
