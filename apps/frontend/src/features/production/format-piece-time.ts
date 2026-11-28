import { formatClock } from '@repo/shared/format'

/** Tempo por peça pode ter fração (ex.: 19,5 s), que o ERP exibe arredondada. */
export function formatPieceTime(seconds: number) {
  if (Number.isInteger(seconds)) {
    return formatClock(seconds)
  }

  const fraction = (seconds % 1).toFixed(1).slice(1).replace('.', ',')

  return `${formatClock(Math.floor(seconds))}${fraction}`
}
