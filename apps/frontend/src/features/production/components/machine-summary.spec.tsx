import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { MachineSummary } from './machine-summary'

const HOUR = 3600

describe('MachineSummary', () => {
  it('mostra fila, carga em dias, atrasadas e horas livres até sexta', () => {
    const order = (number: string, due: string, late = false) =>
      makeQueueOrder(number, due, {
        late,
        effective_setup_seconds: 0,
        piece_seconds: HOUR,
        required_qty: 7,
        produced_qty: 0,
        balance_qty: 7,
        production_seconds: 7 * HOUR,
      })

    render(
      <MachineSummary
        orders={[order('A', '2026-11-20', true), order('B', '2026-12-02')]}
        referenceDate="2026-11-30"
        capacity={{ daily_hours: 8.75, efficiency: 0.8, daily_seconds: 7 * HOUR }}
      />,
    )

    expect(screen.getByText('2 OPs')).toBeInTheDocument()
    expect(screen.getByText('2,0 dias')).toBeInTheDocument()
    expect(screen.getByText('1 OP')).toBeInTheDocument()
    // Semana 30/11 a 04/12 = 35 h; B ocupa 7 h → 28 h livres.
    expect(screen.getByText('28,00 h')).toBeInTheDocument()
  })
})
