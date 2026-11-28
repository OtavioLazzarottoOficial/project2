import { dailyCapacitySeconds, planProduction } from '@repo/shared/plan'
import { weekOf } from '@repo/shared/week'
import { describe, expect, it } from 'vitest'

const HOUR = 3600

describe('weekOf (segunda a sexta)', () => {
  it('vai de segunda a sexta; sábado e domingo ficam na semana da segunda anterior', () => {
    expect(weekOf('2026-11-27')).toEqual({
      start: '2026-11-23',
      end: '2026-11-27',
      last_day: '2026-11-29',
    })
    expect(weekOf('2026-11-29').start).toBe('2026-11-23')
    expect(weekOf('2026-11-30').start).toBe('2026-11-30')
  })
})

describe('dailyCapacitySeconds', () => {
  it('8,8 h a 80% = 7,04 h por dia', () => {
    expect(dailyCapacitySeconds({ daily_hours: 8.8, efficiency: 0.8 })).toBe(25_344)
  })
})

describe('planProduction', () => {
  const capacity_seconds = 8 * HOUR

  it('enche o dia na ordem da fila e divide a OP que não cabe', () => {
    const plan = planProduction(
      [
        { id: 'a', setup_seconds: HOUR, piece_seconds: 60, balance_qty: 300 }, // 1 h + 5 h
        { id: 'b', setup_seconds: 0, piece_seconds: 60, balance_qty: 240 }, // 4 h
      ],
      { start_date: '2026-11-27', capacity_seconds },
    )

    expect(plan.days.map((day) => [day.date, day.used_seconds])).toEqual([
      ['2026-11-27', 8 * HOUR], // sexta
      ['2026-11-30', 2 * HOUR], // segunda (pula o fim de semana)
    ])
    expect(plan.days[0].slices).toEqual([
      {
        id: 'a',
        quantity: 300,
        setup_seconds: HOUR,
        production_seconds: 5 * HOUR,
        starts: true,
        finishes: true,
      },
      {
        id: 'b',
        quantity: 120,
        setup_seconds: 0,
        production_seconds: 2 * HOUR,
        starts: true,
        finishes: false,
      },
    ])
    expect(plan.days[1].slices).toEqual([
      {
        id: 'b',
        quantity: 120,
        setup_seconds: 0,
        production_seconds: 2 * HOUR,
        starts: false,
        finishes: true,
      },
    ])
    expect(plan.finish_by_id).toEqual(
      new Map([
        ['a', '2026-11-27'],
        ['b', '2026-11-30'],
      ]),
    )
  })

  it('começa na segunda quando a data inicial é fim de semana', () => {
    const plan = planProduction(
      [{ id: 'a', setup_seconds: 0, piece_seconds: 10, balance_qty: 6 }],
      { start_date: '2026-11-28', capacity_seconds },
    )

    expect(plan.days.map((day) => day.date)).toEqual(['2026-11-30'])
  })

  it('não divide o setup: se não cabe no resto do dia, a OP começa no dia seguinte', () => {
    const plan = planProduction(
      [
        { id: 'a', setup_seconds: 0, piece_seconds: 60, balance_qty: 450 }, // 7,5 h
        { id: 'b', setup_seconds: HOUR, piece_seconds: 60, balance_qty: 10 },
      ],
      { start_date: '2026-11-23', capacity_seconds },
    )

    expect(plan.days.map((day) => day.slices.map((slice) => slice.id))).toEqual([['a'], ['b']])
    expect(plan.finish_by_id.get('b')).toBe('2026-11-24')
  })

  it('aceita tempo por peça fracionado e OP maior que vários dias', () => {
    const plan = planProduction(
      [{ id: 'a', setup_seconds: 1500, piece_seconds: 19.5, balance_qty: 4000 }],
      { start_date: '2026-11-23', capacity_seconds: 25_344 },
    )
    const produced = plan.days.flatMap((day) => day.slices).reduce((sum, s) => sum + s.quantity, 0)

    expect(produced).toBe(4000)
    expect(plan.days).toHaveLength(4) // 1500 + 78.000 s ≈ 3,1 dias de 7,04 h
    expect(plan.days.every((day) => day.used_seconds <= 25_344)).toBe(true)
  })

  it('fila vazia: um dia sem OPs', () => {
    const plan = planProduction([], { start_date: '2026-11-23', capacity_seconds })

    expect(plan.days).toEqual([
      { date: '2026-11-23', capacity_seconds, used_seconds: 0, slices: [] },
    ])
  })
})
