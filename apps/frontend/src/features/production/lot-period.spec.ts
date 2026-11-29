import { describe, expect, it } from 'vitest'
import { inPeriod, listMonths, monthLabel, weeksOfMonth } from './lot-period'

describe('lot-period', () => {
  it('lista os meses com datas, em ordem, ignorando lotes sem data', () => {
    expect(listMonths(['2026-12-04', null, '2026-11-30', '2026-12-11'])).toEqual([
      { month: '2026-11', count: 1 },
      { month: '2026-12', count: 2 },
    ])
    expect(monthLabel('2026-12')).toBe('Dezembro de 2026')
  })

  it('quebra o mês em semanas de segunda a domingo, recortadas no mês', () => {
    // 01/12/2026 é uma terça.
    expect(weeksOfMonth('2026-12')).toEqual([
      { start: '2026-12-01', end: '2026-12-06', index: 1 },
      { start: '2026-12-07', end: '2026-12-13', index: 2 },
      { start: '2026-12-14', end: '2026-12-20', index: 3 },
      { start: '2026-12-21', end: '2026-12-27', index: 4 },
      { start: '2026-12-28', end: '2026-12-31', index: 5 },
    ])
    // 01/02/2027 é uma segunda e fevereiro tem 28 dias: 4 semanas cheias.
    expect(weeksOfMonth('2027-02')).toHaveLength(4)
  })

  it('filtra pela data dentro do mês e da semana', () => {
    const [, second] = weeksOfMonth('2026-12')

    expect(inPeriod(null, null, null)).toBe(true)
    expect(inPeriod(null, '2026-12', null)).toBe(false)
    expect(inPeriod('2026-12-04', '2026-12', null)).toBe(true)
    expect(inPeriod('2026-11-30', '2026-12', null)).toBe(false)
    expect(inPeriod('2026-12-04', '2026-12', second)).toBe(false)
    expect(inPeriod('2026-12-13', '2026-12', second)).toBe(true)
  })
})
