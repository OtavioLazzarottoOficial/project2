/**
 * Campo de tempo digitado pelo PCP: aceita "HH:MM:SS", "MM:SS" ou só segundos
 * ("19,5"). Segundos podem ter fração (cronômetro).
 */
export function parseDurationInput(text: string): number | null {
  const value = text.trim().replace(',', '.')

  if (!value) return null

  const parts = value.split(':')

  if (parts.length > 3 || parts.some((part) => !/^\d+(\.\d+)?$/.test(part))) return null

  const numbers = parts.map(Number)

  if (numbers.slice(0, -1).some((part) => !Number.isInteger(part))) return null

  const seconds = numbers.reduce((total, part) => total * 60 + part, 0)

  return Number.isFinite(seconds) ? Math.round(seconds * 100) / 100 : null
}

const pad = (value: number) => String(value).padStart(2, '0')

/** 19,5 → "00:00:19,5"; 3725 → "01:02:05". */
export function formatDurationInput(totalSeconds: number): string {
  const rounded = Math.round(totalSeconds * 100) / 100
  const whole = Math.floor(rounded)
  const fraction = Math.round((rounded - whole) * 100)
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const seconds = whole % 60
  const base = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`

  if (fraction === 0) return base

  return `${base},${String(fraction).padStart(2, '0').replace(/0$/, '')}`
}
