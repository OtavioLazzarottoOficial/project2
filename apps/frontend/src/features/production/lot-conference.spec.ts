import { describe, expect, it } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { buildLotConference, lotDeadlines, type MachineQueue } from './lot-conference'
import type { LotSchedule, SectorTarget } from './lot-schedules-api'

const HOUR = 3600

function schedule(lot: string, usinagem: SectorTarget, product = `Produto ${lot}`): LotSchedule {
  return {
    id: `${lot}-${product}`,
    line: 'Linha dos montados',
    lot,
    product,
    quantity: 10,
    sectors: { usinagem },
    source_line: 3,
    imported_at: '2026-11-28T12:00:00.000Z',
  } as LotSchedule
}

const date = (value: string): SectorTarget => ({ status: 'DATE', date: value, raw: value })
const done: SectorTarget = { status: 'DONE', date: null, raw: 'ok' }
const unknown: SectorTarget = { status: 'UNKNOWN', date: null, raw: '#VALUE!' }

/** 4 h por dia a partir de segunda, 30/11/2026. */
function queue(name: string, orders: ReturnType<typeof makeQueueOrder>[]): MachineQueue {
  return {
    machine: { id: name, name },
    orders,
    reference_date: '2026-11-30',
    capacity: { daily_hours: 4, efficiency: 1, daily_seconds: 4 * HOUR },
  }
}

/** OP sem setup com `hours` de produção (peças de 1 h), entrega 01/12. */
function order(number: string, lot: string, hours: number, late = false) {
  return makeQueueOrder(number, late ? '2026-11-20' : '2026-12-01', {
    lot,
    late,
    effective_setup_seconds: 0,
    piece_seconds: HOUR,
    balance_qty: hours,
  })
}

describe('lotDeadlines', () => {
  it('usa a data Usi mais cedo do lote e ignora "ok" e sem data', () => {
    const deadlines = lotDeadlines([
      schedule('1144', date('2026-12-04')),
      schedule('1144', date('2026-12-02'), 'Outro produto'),
      schedule('1145', done),
      schedule('1146', unknown),
    ])

    expect([...deadlines]).toEqual([['1144', '2026-12-02']])
  })
})

describe('buildLotConference', () => {
  it('fica verde com o ok do PCP mesmo com saldo no sequenciamento', () => {
    const [lot] = buildLotConference(
      [schedule('1144', date('2026-12-01'))],
      [queue('Artist B', [order('1', '1144', 12)])],
      { confirmed: new Set(['Linha dos montados::1144']) },
    )

    expect(lot).toMatchObject({ status: 'confirmed', confirmed: true })
  })

  it('fica verde sozinho quando todas as OPs do lote já foram produzidas', () => {
    const [produced, notImported] = buildLotConference(
      [schedule('1144', date('2026-12-01')), schedule('1145', date('2026-12-02'))],
      [queue('Artist B', [])],
      { lotOrders: new Map([['1144', { total: 3, pending: 0 }]]) },
    )

    expect(produced.status).toBe('completed')
    // Lote sem nenhuma OP importada não fica verde.
    expect(notImported.status).toBe('no_orders')
  })

  it('considera o dia escolhido pelo PCP no término do lote', () => {
    const moved = { ...order('1', '1144', 2), planned_date: '2026-12-04' }
    const [lot] = buildLotConference(
      [schedule('1144', date('2026-12-02'))],
      [queue('Artist B', [moved])],
    )

    expect(lot).toMatchObject({ finish: '2026-12-04', status: 'late', days: 2 })
  })

  it('usa o último dia entre todas as máquinas e compara com a data Usi', () => {
    const result = buildLotConference(
      [schedule('1201', date('2026-12-01')), schedule('1202', date('2026-12-01'))],
      [
        // JET: 10 h não cabem até 01/12, então é o quanto antes: 1201 na
        // segunda (4 h) e 1202 de terça a quarta (6 h).
        queue('JET', [order('A', '1201', 4), order('B', '1202', 6)]),
        // CNC: mais 2 h do 1201, no dia da entrega (terça).
        queue('CNC', [order('C', '1201', 2)]),
      ],
    )

    expect(result.map((item) => [item.lot, item.finish, item.status, item.days])).toEqual([
      ['1201', '2026-12-01', 'on_time', 0],
      ['1202', '2026-12-02', 'late', 1],
    ])
    expect(result[0].machines).toEqual(['CNC', 'JET'])
  })

  it('classifica concluído, divergente, sem OPs, sem data e entrega vencida', () => {
    const result = buildLotConference(
      [
        schedule('1140', done),
        schedule('1141', done),
        schedule('1142', date('2026-12-04')),
        schedule('1146', unknown),
        schedule('1194', date('2026-12-04')),
      ],
      [queue('JET', [order('A', '1141', 1), order('B', '1194', 1, true), order('C', '1146', 1)])],
    )
    const status = Object.fromEntries(result.map((item) => [item.lot, item.status]))

    expect(status).toEqual({
      '1140': 'done',
      '1141': 'divergent',
      '1142': 'no_orders',
      '1146': 'no_date',
      '1194': 'overdue',
    })
  })

  it('junta linhas do mesmo lote e usa o prazo mais cedo', () => {
    const result = buildLotConference(
      [
        schedule('1145', date('2026-12-03'), 'Mesa Paglia'),
        schedule('1145', date('2026-12-02'), 'Mesa Walnut'),
      ],
      [queue('JET', [order('A', '1145', 1)])],
    )

    expect(result).toHaveLength(1)
    expect(result[0].deadline).toBe('2026-12-02')
    expect(result[0].products).toEqual(['Mesa Paglia', 'Mesa Walnut'])
  })
})
