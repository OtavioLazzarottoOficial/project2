import { describe, expect, it } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { initialRows, isDirty, manualItems, rowError, sortRows } from './manual-sequence'
import { readNewOrder } from './new-order'

describe('sequência digitada', () => {
  const orders = [
    makeQueueOrder('A', '2026-12-08'),
    makeQueueOrder('B', '2026-12-09', { planned_date: '2026-12-10' }),
    makeQueueOrder('C', '2026-12-10'),
  ]

  it('começa na ordem da fila, com o dia já escolhido', () => {
    const rows = initialRows(orders)

    expect(rows.map((row) => [row.order.number, row.position, row.date])).toEqual([
      ['A', '1', ''],
      ['B', '2', '2026-12-10'],
      ['C', '3', ''],
    ])
    expect(isDirty(rows, orders)).toBe(false)
  })

  it('ordena pelos números digitados e monta os itens para salvar', () => {
    const rows = initialRows(orders)

    rows[0].position = '3'
    rows[2].position = '1'
    rows[2].date = '2026-12-09'

    expect(sortRows(rows).map((row) => row.order.number)).toEqual(['C', 'B', 'A'])
    expect(manualItems(rows)).toEqual([
      { order_id: 'C', planned_date: '2026-12-09' },
      { order_id: 'B', planned_date: '2026-12-10' },
      { order_id: 'A', planned_date: null },
    ])
    expect(isDirty(rows, orders)).toBe(true)
  })

  it('aponta ordem inválida, dia passado e fim de semana', () => {
    const [row] = initialRows(orders)

    expect(rowError({ ...row, position: '0' }, '2026-12-07')).toMatch(/Ordem/)
    expect(rowError({ ...row, date: '2026-12-04' }, '2026-12-07')).toBe('Dia já passou')
    expect(rowError({ ...row, date: '2026-12-12' }, '2026-12-07')).toBe('Dia não é útil')
    expect(rowError({ ...row, date: '2026-12-08' }, '2026-12-07')).toBeNull()
  })
})

describe('nova OP digitada', () => {
  const draft = {
    number: '90000001',
    product: '8190 - Espelho',
    lot: '1144',
    component: '734224 - Montante',
    dimensions: '1880 x 60 x 29',
    gauge: '',
    schedule_date: '2026-12-07',
    due_date: '2026-12-11',
    required_qty: '50',
    previous_activity_qty: '',
    pieces_per_cycle: '1',
    setup: '00:10:00',
    piece: '20',
  }

  it('monta a OP com atividade anterior igual ao necessário e tempos em segundos', () => {
    const result = readNewOrder(draft, 'm1')

    expect('input' in result && result.input).toMatchObject({
      machine_id: 'm1',
      dimensions: '1880 x 60 x 29 mm',
      required_qty: 50,
      previous_activity_qty: 50,
      setup_seconds: 600,
      piece_seconds: 20,
      gauge: null,
    })
  })

  it('aponta os campos inválidos', () => {
    const result = readNewOrder(
      { ...draft, number: '', dimensions: 'grande', piece: '0', required_qty: 'x' },
      'm1',
    )

    expect('errors' in result && Object.keys(result.errors).sort()).toEqual([
      'dimensions',
      'number',
      'piece',
      'required_qty',
    ])
  })
})
