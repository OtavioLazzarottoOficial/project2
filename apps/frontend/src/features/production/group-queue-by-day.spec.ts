import { describe, expect, it } from 'vitest'
import { makeQueueOrder as order } from '@/test/queue-order'
import { groupDaysByWeek, groupQueueByDay } from './group-queue-by-day'

describe('groupQueueByDay', () => {
  it('agrupa OPs seguidas com a mesma entrega e soma os totais do dia', () => {
    const days = groupQueueByDay([
      order('1', '2026-11-12', { late: true }),
      order('2', '2026-11-12', { effective_setup_seconds: 0 }),
      order('3', '2026-11-13'),
    ])

    expect(days.map((day) => [day.due_date, day.start_index, day.orders.length])).toEqual([
      ['2026-11-12', 0, 2],
      ['2026-11-13', 2, 1],
    ])
    expect(days[0]).toMatchObject({ late: true, continuation: false })
    expect(days[0].totals).toEqual({
      area_m2: 2.5,
      previous_activity_qty: 20,
      required_qty: 20,
      produced_qty: 4,
      balance_qty: 16,
      pieces_per_cycle: 2,
      setup_seconds: 120,
      effective_setup_seconds: 60,
      piece_seconds: 39,
      production_seconds: 312,
    })
    expect(days[1].late).toBe(false)
  })

  it('mantém a ordem da fila quando a reordenação intercala datas', () => {
    const days = groupQueueByDay([
      order('1', '2026-11-12'),
      order('2', '2026-11-13'),
      order('3', '2026-11-12'),
    ])

    expect(days.map((day) => [day.due_date, day.continuation, day.start_index])).toEqual([
      ['2026-11-12', false, 0],
      ['2026-11-13', false, 1],
      ['2026-11-12', true, 2],
    ])
  })

  it('fila vazia', () => {
    expect(groupQueueByDay([])).toEqual([])
  })
})

describe('groupDaysByWeek', () => {
  it('soma m² e quantidades por semana de segunda a sexta (fim de semana conta na semana)', () => {
    const weeks = groupDaysByWeek(
      groupQueueByDay([
        order('1', '2026-11-23', { area_m2: 1.5 }), // segunda
        order('2', '2026-11-29', { area_m2: 2.25 }), // domingo
        order('3', '2026-11-30', { area_m2: 4 }), // segunda seguinte
      ]),
    )

    expect(weeks.map((week) => [week.start, week.end, week.days.length])).toEqual([
      ['2026-11-23', '2026-11-27', 2],
      ['2026-11-30', '2026-12-04', 1],
    ])
    expect(weeks[0].totals).toMatchObject({ area_m2: 3.75, required_qty: 20, balance_qty: 16 })
    expect(weeks[1].totals.area_m2).toBe(4)
  })

  it('marca a semana que volta a aparecer depois de outra', () => {
    const weeks = groupDaysByWeek(
      groupQueueByDay([
        order('1', '2026-11-23'),
        order('2', '2026-12-01'),
        order('3', '2026-11-24'),
      ]),
    )

    expect(weeks.map((week) => [week.start, week.continuation])).toEqual([
      ['2026-11-23', false],
      ['2026-11-30', false],
      ['2026-11-23', true],
    ])
  })
})
