import { describe, expect, it } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { buildSequencePrint, cleanProduct, groupSequenceByDay } from './sequence-print'

const DAY = 8 * 3600

describe('buildSequencePrint', () => {
  it('imprime pelo dia sequenciado, não pela entrega do ERP', () => {
    const orders = [
      // Atrasada (entrega 25/11) colocada pelo PCP no dia 09/12.
      makeQueueOrder('A', '2026-11-25', { late: true, planned_date: '2026-12-09' }),
      // Entrega 08/12 no ERP, mas fixada para 10/12.
      makeQueueOrder('B', '2026-12-08', { planned_date: '2026-12-10' }),
      // Atrasada sem dia escolhido.
      makeQueueOrder('C', '2026-11-20', { late: true }),
      // Em "Para reorganizar".
      makeQueueOrder('D', '2026-11-21', { late: true, on_hold: true }),
    ]

    const sections = buildSequencePrint(orders, '2026-12-08', DAY)

    expect(sections.map((s) => [s.kind, s.date, s.rows.map((r) => r.order.number)])).toEqual([
      ['late', '2026-11-20', ['C']],
      ['day', '2026-12-09', ['A']],
      ['day', '2026-12-10', ['B']],
      ['hold', '', ['D']],
    ])
    expect(sections[1]).toMatchObject({ quantity: 8, used_seconds: 60 + 156 })
  })
})

describe('cleanProduct', () => {
  it('tira o resumo por data que veio colado antes do produto', () => {
    expect(
      cleanProduct(
        '16/11/2026 80,0 0,0 80,00 03:46:40 02/12/2026 400,0 0,0 400,00 03:20:00 9668 - Criado Mudo 3 Gavetas',
      ),
    ).toBe('9668 - Criado Mudo 3 Gavetas')
    expect(cleanProduct('5746 - MV4007 Tampo Mesa')).toBe('5746 - MV4007 Tampo Mesa')
  })
})

describe('groupSequenceByDay', () => {
  const machine = (id: string, dates: string[]) => ({
    id,
    name: id,
    capacity_seconds: DAY,
    reference_date: '2026-12-08',
    sections: [
      { kind: 'late' as const, date: '2026-11-20', rows: [], quantity: 0, used_seconds: 0 },
      ...dates.map((date) => ({
        kind: 'day' as const,
        date,
        rows: [],
        quantity: 0,
        used_seconds: 0,
      })),
    ],
  })

  it('junta o mesmo dia de todas as máquinas, na ordem escolhida', () => {
    const groups = groupSequenceByDay([
      machine('Artist', ['2026-12-10', '2026-12-09']),
      machine('Jet', ['2026-12-10', '2026-12-11']),
    ])

    expect(
      groups.map((g) => [g.date, g.machines.map((m) => [m.machine.id, m.section?.date])]),
    ).toEqual([
      [
        '2026-12-09',
        [
          ['Artist', '2026-12-09'],
          ['Jet', undefined],
        ],
      ],
      [
        '2026-12-10',
        [
          ['Artist', '2026-12-10'],
          ['Jet', '2026-12-10'],
        ],
      ],
      [
        '2026-12-11',
        [
          ['Artist', undefined],
          ['Jet', '2026-12-11'],
        ],
      ],
    ])
  })

  it('filtra um dia só', () => {
    const groups = groupSequenceByDay(
      [machine('Artist', ['2026-12-10']), machine('Jet', ['2026-12-11'])],
      '2026-12-10',
    )

    expect(groups).toHaveLength(1)
    expect(groups[0].machines.map((m) => Boolean(m.section))).toEqual([true, false])
  })
})
