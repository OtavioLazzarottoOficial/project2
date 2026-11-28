import { formatNumber } from '@repo/shared/format'

const weekdayFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' })

/** "Segunda-feira" a partir de uma data ISO (yyyy-mm-dd). */
export function weekdayName(isoDate: string) {
  const name = weekdayFormat.format(new Date(`${isoDate}T00:00:00Z`))

  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** "7,04 h" a partir de segundos. */
export function hours(seconds: number) {
  return `${formatNumber(seconds / 3600)} h`
}
