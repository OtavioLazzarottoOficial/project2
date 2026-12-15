import { describe, expect, it } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { buildDailyPlan } from './daily-plan'
import { dayOrderRequest, moveItem, sequenceRows, sortByPriority } from './day-sequence'

const HOUR = 3600
const order = (number: string, due: string, hours = 1) =>
  makeQueueOrder(number, due, {
    effective_setup_seconds: 0,
    piece_seconds: HOUR,
    required_qty: hours,
    produced_qty: 0,
    balance_qty: hours,
  })

describe('sequência do dia', () => {
  it('lista as OPs que começam no dia, sem a continuação do dia anterior', () => {
    const days = buildDailyPlan([order('A', '2026-11-30', 10), order('B', '2026-12-01', 1)], {
      start_date: '2026-11-30',
      capacity_seconds: 8 * HOUR,
      mode: 'cheio',
    }).flatMap((week) => week.days)

    // A começa 30/11 e continua 01/12; B começa 01/12.
    expect(sequenceRows(days[1], false).map((row) => row.order.number)).toEqual(['B'])
  })

  it('ordena pela prioridade digitada, mantendo a ordem atual no empate', () => {
    expect(sortByPriority(['A', 'B', 'C', 'D'], [3, 1, 4, 1])).toEqual(['B', 'D', 'A', 'C'])
    expect(moveItem(['A', 'B', 'C'], 0, 2)).toEqual(['B', 'C', 'A'])
  })

  it('não fixa o dia quando a nova ordem respeita as entregas', () => {
    const request = dayOrderRequest([order('B', '2026-11-30'), order('A', '2026-11-30')], {
      date: '2026-11-30',
      referenceDate: '2026-11-30',
      mode: 'entrega',
      isLateDay: false,
    })

    expect(request).toEqual({ order_ids: ['B', 'A'] })
  })

  it('fixa no dia as OPs adiantadas de outra entrega quando a ordem as passa à frente', () => {
    const request = dayOrderRequest([order('X', '2026-12-01'), order('A', '2026-11-30')], {
      date: '2026-11-30',
      referenceDate: '2026-11-30',
      mode: 'entrega',
      isLateDay: false,
    })

    expect(request).toEqual({
      order_ids: ['X', 'A'],
      pin: { date: '2026-11-30', order_ids: ['X'] },
    })
  })

  it('fixa o dia quando uma OP sem dia fixo passa à frente de uma fixada', () => {
    const fixed = { ...order('F', '2026-11-30'), planned_date: '2026-11-30' }
    const request = dayOrderRequest([order('A', '2026-11-30'), fixed], {
      date: '2026-11-30',
      referenceDate: '2026-11-30',
      mode: 'cheio',
      isLateDay: false,
    })

    expect(request.pin).toEqual({ date: '2026-11-30', order_ids: ['A'] })
  })

  it('no modo dias cheios e nos atrasados só reordena a fila', () => {
    const ordered = [order('X', '2026-12-01'), order('A', '2026-11-30')]

    expect(
      dayOrderRequest(ordered, {
        date: '2026-11-30',
        referenceDate: '2026-11-30',
        mode: 'cheio',
        isLateDay: false,
      }).pin,
    ).toBeUndefined()
    expect(
      dayOrderRequest(ordered, {
        date: '2026-11-20',
        referenceDate: '2026-11-30',
        mode: 'entrega',
        isLateDay: true,
      }).pin,
    ).toBeUndefined()
  })
})
