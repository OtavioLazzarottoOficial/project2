import { describe, expect, it } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import {
  appendEmptyWeeks,
  applyLateFit,
  buildDailyPlan,
  buildLateDays,
  fillLastWeek,
  fitLateDays,
  freeSeconds,
  isInDailyPlan,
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
      // 240 peças × 60 s (4 h) sem setup; entrega sexta.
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

    // B entrega sexta: vai antes de A (entrega segunda), mesmo estando depois na fila.
    const [friday] = weeks[0].days

    expect(
      friday.rows.map((row) => [row.order.number, row.quantity, row.area_m2, row.index]),
    ).toEqual([['B', 240, 24, 1]])
    expect(friday.rows[0]).toMatchObject({ starts: true, finishes: true, late_finish: false })
    expect(friday.totals).toEqual({
      quantity: 240,
      area_m2: 24,
      setup_seconds: 0,
      production_seconds: 4 * HOUR,
      used_seconds: 4 * HOUR,
      capacity_seconds: 8 * HOUR,
    })

    const monday = weeks[1].days[0]

    expect(monday.rows).toEqual([
      expect.objectContaining({ quantity: 300, area_m2: 30, starts: true, finishes: true }),
    ])
    expect(weeks[1].totals).toMatchObject({ quantity: 300, area_m2: 30, used_seconds: 6 * HOUR })
  })
})

describe('buildDailyPlan pela data de entrega', () => {
  const order = (number: string, due: string, seconds: number) =>
    makeQueueOrder(number, due, {
      effective_setup_seconds: 0,
      piece_seconds: 1,
      required_qty: seconds,
      produced_qty: 0,
      balance_qty: seconds,
      area_m2: 0,
    })
  const plan = (orders: ReturnType<typeof order>[]) =>
    buildDailyPlan(orders, { start_date: '2026-11-28', capacity_seconds: 7 * HOUR })
      .flatMap((week) => week.days)
      .map((day) => [day.date, day.totals.used_seconds / HOUR])

  it('deixa cada OP no dia da entrega e os dias sem entrega livres (como no mapa do ERP)', () => {
    // Sábado 28/11: o plano começa na segunda 30/11.
    expect(
      plan([
        order('A', '2026-11-30', 1.5 * HOUR),
        order('B', '2026-12-03', 4 * HOUR),
        order('C', '2026-12-04', 5 * HOUR),
      ]),
    ).toEqual([
      ['2026-11-30', 1.5],
      ['2026-12-01', 0],
      ['2026-12-02', 0],
      ['2026-12-03', 4],
      ['2026-12-04', 5],
    ])
  })

  it('o dia escolhido pelo PCP substitui a entrega, mesmo depois dela', () => {
    expect(
      plan([
        { ...order('A', '2026-11-30', 2 * HOUR), planned_date: '2026-12-02' },
        order('B', '2026-11-30', 1 * HOUR),
      ]),
    ).toEqual([
      ['2026-11-30', 1],
      ['2026-12-01', 0],
      ['2026-12-02', 2],
    ])
  })

  it('OP com dia escolhido começa nele mesmo com a semana cheia (não é adiantada)', () => {
    // 7 h/dia de 30/11 a 03/12 = 28 h; as entregas de 03/12 somam 28 h.
    // A OP fixada em 03/12 entra primeiro em 03/12 e as outras continuam em 04/12.
    const full = ['C1', 'C2', 'C3', 'C4'].map((number) => order(number, '2026-12-03', 7 * HOUR))
    const fixed = { ...order('X', '2026-11-30', 3 * HOUR), planned_date: '2026-12-03' }
    const days = buildDailyPlan([fixed, ...full], {
      start_date: '2026-11-30',
      capacity_seconds: 7 * HOUR,
    }).flatMap((week) => week.days)
    const numbersOn = (date: string) =>
      days.find((day) => day.date === date)?.rows.map((row) => row.order.number) ?? []

    expect(numbersOn('2026-12-03')[0]).toBe('X')
    expect(numbersOn('2026-12-02')).not.toContain('X')
    expect(numbersOn('2026-12-04')).toContain('C4')
    expect(numbersOn('2026-11-30')).toEqual(['C1'])
  })

  it('OPs levadas para um dia empurram as do dia para os dias seguintes', () => {
    // 7 h/dia. A (entrega 30/11) e B (entrega 04/12) cabem nos dias delas;
    // levar A para 04/12 põe A primeiro e empurra B para 07/12; 30/11 fica livre.
    const a = { ...order('A', '2026-11-30', 7 * HOUR), planned_date: '2026-12-04' }
    const b = order('B', '2026-12-04', 7 * HOUR)
    const days = buildDailyPlan([a, b], {
      start_date: '2026-11-30',
      capacity_seconds: 7 * HOUR,
    }).flatMap((week) => week.days)
    const numbersOn = (date: string) =>
      days.find((day) => day.date === date)?.rows.map((row) => row.order.number) ?? []

    expect(numbersOn('2026-11-30')).toEqual([])
    expect(numbersOn('2026-12-04')).toEqual(['A'])
    expect(numbersOn('2026-12-07')).toEqual(['B'])
  })

  it('OP no card Para reorganizar sai dos dias e dos atrasados', () => {
    const held = { ...order('H', '2026-11-20', 2 * HOUR), late: true, on_hold: true }
    const heldOnTime = { ...order('K', '2026-12-01', 2 * HOUR), on_hold: true }

    expect(buildLateDays([held], '2026-11-30')).toEqual([])
    expect(isInDailyPlan(held)).toBe(false)
    expect(isInDailyPlan(heldOnTime)).toBe(false)
  })

  it('OP atrasada com dia escolhido sai dos atrasados e vai para o dia', () => {
    const late = {
      ...order('A', '2026-11-20', 2 * HOUR),
      late: true,
      planned_date: '2026-12-01',
    }

    expect(buildLateDays([late], '2026-11-30')).toEqual([])
    expect(isInDailyPlan(late)).toBe(true)
    expect(isInDailyPlan({ ...late, planned_date: null })).toBe(false)
    expect(plan([late])).toEqual([
      ['2026-11-30', 0],
      ['2026-12-01', 2],
    ])
  })

  it('usa a entrega para o dia mesmo quando a OP está antes na fila', () => {
    // C (04/12) ficou no topo da fila: continua no dia 04/12, não no dia 30.
    expect(plan([order('C', '2026-12-04', 2 * HOUR), order('A', '2026-11-30', HOUR)])).toEqual([
      ['2026-11-30', 1],
      ['2026-12-01', 0],
      ['2026-12-02', 0],
      ['2026-12-03', 0],
      ['2026-12-04', 2],
    ])
  })

  it('adianta para os dias anteriores só o que não cabe no dia da entrega', () => {
    expect(plan([order('A', '2026-12-03', 4 * HOUR), order('B', '2026-12-04', 10 * HOUR)])).toEqual(
      [
        ['2026-11-30', 0],
        ['2026-12-01', 0],
        ['2026-12-02', 0],
        ['2026-12-03', 7],
        ['2026-12-04', 7],
      ],
    )
  })

  it('no modo "cheio" enche cada dia o quanto antes, sem esperar a entrega', () => {
    const days = buildDailyPlan(
      [
        order('A', '2026-11-30', 1.5 * HOUR),
        order('B', '2026-12-03', 4 * HOUR),
        order('C', '2026-12-04', 5 * HOUR),
      ],
      { start_date: '2026-11-28', capacity_seconds: 7 * HOUR, mode: 'cheio' },
    )
      .flatMap((week) => week.days)
      .map((day) => [day.date, day.totals.used_seconds / HOUR])

    expect(days).toEqual([
      ['2026-11-30', 7],
      ['2026-12-01', 3.5],
    ])
  })

  it('faz o quanto antes quando nem começando hoje dá tempo', () => {
    expect(plan([order('A', '2026-11-30', 6 * HOUR), order('B', '2026-12-01', 10 * HOUR)])).toEqual(
      [
        ['2026-11-30', 7],
        ['2026-12-01', 7],
        ['2026-12-02', 2],
      ],
    )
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
          makeQueueOrder('A', '2026-11-30', {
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

describe('appendEmptyWeeks', () => {
  it('acrescenta a semana seguinte vazia (segunda a sexta)', () => {
    const weeks = buildDailyPlan([makeQueueOrder('A', '2026-12-04')], {
      start_date: '2026-11-30',
      capacity_seconds: 8 * HOUR,
      mode: 'cheio',
    })
    const extended = appendEmptyWeeks(fillLastWeek(weeks, 8 * HOUR), 8 * HOUR)
    const last = extended.at(-1)

    expect(last?.start).toBe('2026-12-07')
    expect(last?.days.map((day) => day.date)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ])
    expect(last?.totals.capacity_seconds).toBe(5 * 8 * HOUR)
  })
})

describe('fitLateDays', () => {
  it('encaixa as atrasadas só nas horas livres, dividindo peças entre dias', () => {
    // Plano: segunda com 3 h de carga (1 h livre), terça a sexta livres (4 h cada).
    const weeks = fillLastWeek(
      buildDailyPlan(
        [
          makeQueueOrder('A', '2026-11-30', {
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
