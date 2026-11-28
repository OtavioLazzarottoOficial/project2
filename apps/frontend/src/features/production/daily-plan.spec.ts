import { describe, expect, it } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import {
  applyLateFit,
  buildDailyPlan,
  buildLateDays,
  fillLastWeek,
  fitLateDays,
  freeSeconds,
} from './daily-plan'

const HOUR = 3600

describe('buildDailyPlan', () => {
  it('distribui a fila por dia útil com m² proporcional e total da semana', () => {
    const orders = [
      // 1 h de setup + 300 peças × 60 s (5 h); m² 30 para 300 peças.
      makeQueueOrder('A', '2026-11-30', {
        effective_setup_seconds: HOUR,
        piece_seconds: 60,
        required_qty: 300,
        produced_qty: 0,
        balance_qty: 300,
        area_m2: 30,
      }),
      // 240 peças × 60 s (4 h) sem setup; entrega sexta, mas termina segunda.
      makeQueueOrder('B', '2026-11-27', {
        effective_setup_seconds: 0,
        piece_seconds: 60,
        required_qty: 240,
        produced_qty: 0,
        balance_qty: 240,
        area_m2: 24,
      }),
    ]

    const weeks = buildDailyPlan(orders, {
      start_date: '2026-11-27',
      capacity_seconds: 8 * HOUR,
    })

    expect(weeks.map((week) => [week.start, week.end, week.days.map((day) => day.date)])).toEqual([
      ['2026-11-23', '2026-11-27', ['2026-11-27']],
      ['2026-11-30', '2026-12-04', ['2026-11-30']],
    ])

    const [friday] = weeks[0].days

    expect(
      friday.rows.map((row) => [row.order.number, row.quantity, row.area_m2, row.index]),
    ).toEqual([
      ['A', 300, 30, 0],
      ['B', 120, 12, 1],
    ])
    expect(friday.rows[1]).toMatchObject({ starts: true, finishes: false, late_finish: true })
    expect(friday.totals).toEqual({
      quantity: 420,
      area_m2: 42,
      setup_seconds: HOUR,
      production_seconds: 7 * HOUR,
      used_seconds: 8 * HOUR,
      capacity_seconds: 8 * HOUR,
    })

    const monday = weeks[1].days[0]

    expect(monday.rows).toEqual([
      expect.objectContaining({ quantity: 120, area_m2: 12, starts: false, finishes: true }),
    ])
    expect(weeks[1].totals).toMatchObject({ quantity: 120, area_m2: 12, used_seconds: 2 * HOUR })
  })
})

describe('buildLateDays', () => {
  it('agrupa as OPs atrasadas pela data de entrega com todo o saldo pendente', () => {
    const days = buildLateDays(
      [
        makeQueueOrder('A', '2026-11-23', { late: true, balance_qty: 8, piece_seconds: 10 }),
        makeQueueOrder('B', '2026-12-01', { late: false }),
        makeQueueOrder('C', '2026-11-20', { late: true, balance_qty: 4, piece_seconds: 10 }),
        makeQueueOrder('D', '2026-11-23', { late: true, balance_qty: 2, piece_seconds: 10 }),
      ],
      '2026-11-30',
    )

    expect(
      days.map((day) => [day.date, day.days_late, day.rows.map((row) => row.order.id)]),
    ).toEqual([
      ['2026-11-20', 10, ['C']],
      ['2026-11-23', 7, ['A', 'D']],
    ])
    expect(days[1].rows.map((row) => row.index)).toEqual([0, 3])
    expect(days[1].totals.quantity).toBe(10)
    expect(days[1].totals.production_seconds).toBe(100)
  })
})

describe('fillLastWeek', () => {
  it('completa a última semana até sexta com dias livres e soma a capacidade', () => {
    // 2 h de carga numa segunda: o plano termina no mesmo dia.
    const weeks = fillLastWeek(
      buildDailyPlan(
        [
          makeQueueOrder('A', '2026-12-04', {
            effective_setup_seconds: 0,
            piece_seconds: 900,
            balance_qty: 8,
          }),
        ],
        { start_date: '2026-11-30', capacity_seconds: 4 * HOUR },
      ),
      4 * HOUR,
    )

    expect(weeks[0].days.map((day) => day.date)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
    ])
    expect(freeSeconds(weeks[0].days[0].totals)).toBe(2 * HOUR)
    expect(freeSeconds(weeks[0].days[4].totals)).toBe(4 * HOUR)
    expect(weeks[0].totals.capacity_seconds).toBe(20 * HOUR)
  })
})

describe('fitLateDays', () => {
  it('encaixa as atrasadas só nas horas livres, dividindo peças entre dias', () => {
    // Plano: segunda com 3 h de carga (1 h livre), terça a sexta livres (4 h cada).
    const weeks = fillLastWeek(
      buildDailyPlan(
        [
          makeQueueOrder('A', '2026-12-04', {
            effective_setup_seconds: 0,
            piece_seconds: 900,
            balance_qty: 12,
          }),
        ],
        { start_date: '2026-11-30', capacity_seconds: 4 * HOUR },
      ),
      4 * HOUR,
    )
    // Atrasada: 30 min de setup + 10 peças de 30 min (5,5 h no total).
    const lateDays = buildLateDays(
      [
        makeQueueOrder('L', '2026-11-23', {
          late: true,
          effective_setup_seconds: HOUR / 2,
          piece_seconds: HOUR / 2,
          balance_qty: 10,
        }),
      ],
      '2026-11-30',
    )

    const fit = fitLateDays(
      lateDays,
      weeks.flatMap((week) => week.days),
    )

    // Segunda: 30 min setup + 1 peça; terça: 8 peças; quarta: 1 peça.
    expect(fit.placements_by_order.get('L')).toEqual([
      { date: '2026-11-30', quantity: 1 },
      { date: '2026-12-01', quantity: 8 },
      { date: '2026-12-02', quantity: 1 },
    ])
    expect(fit.unfitted_seconds).toBe(0)

    const fitted = applyLateFit(weeks, fit)

    expect(freeSeconds(fitted[0].days[0].totals)).toBe(0)
    expect(fitted[0].days[0].rows.map((row) => row.order.id)).toEqual(['A', 'L'])
    expect(fitted[0].totals.used_seconds).toBe(3 * HOUR + 5.5 * HOUR)
  })

  it('informa o tempo que não coube', () => {
    const weeks = buildDailyPlan([], { start_date: '2026-12-04', capacity_seconds: HOUR })
    const lateDays = buildLateDays(
      [
        makeQueueOrder('L', '2026-11-23', {
          late: true,
          effective_setup_seconds: 0,
          piece_seconds: HOUR / 2,
          balance_qty: 3,
        }),
      ],
      '2026-12-04',
    )

    const fit = fitLateDays(
      lateDays,
      weeks.flatMap((week) => week.days),
    )

    expect(fit.placements_by_order.get('L')).toEqual([{ date: '2026-12-04', quantity: 2 }])
    expect(fit.unfitted_seconds).toBe(HOUR / 2)
  })
})
