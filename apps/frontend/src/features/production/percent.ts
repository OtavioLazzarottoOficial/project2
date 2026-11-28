/** Percentual inteiro de `part` sobre `total`, limitado a 100; 0 quando não há total. */
export function percent(part: number, total: number) {
  return total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0
}
