import { describe, expect, it } from 'vitest'
import { dayWarnings } from './plan-day-warnings'

const order = { due_date: '2026-11-30', lot: '1144' }

describe('dayWarnings', () => {
  it('avisa quando o dia excede o prazo do lote e a entrega', () => {
    const warnings = dayWarnings('2026-12-02', order, '2026-12-01')

    expect(warnings.map((warning) => warning.tone)).toEqual(['danger', 'warning'])
    expect(warnings[0].text).toContain('prazo de usinagem do lote 1144')
    expect(warnings[0].text).toContain('em 1 dia')
    expect(warnings[1].text).toContain('em 2 dias')
  })

  it('sem avisos dentro dos prazos; fim de semana bloqueia', () => {
    expect(dayWarnings('2026-11-30', order, '2026-12-01')).toEqual([])
    expect(dayWarnings('2026-11-28', order, null)[0].tone).toBe('error')
  })
})
