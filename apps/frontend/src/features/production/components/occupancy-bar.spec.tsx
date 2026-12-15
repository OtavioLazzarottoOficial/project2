import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { OccupancyBar } from './occupancy-bar'

describe('OccupancyBar', () => {
  it('enche os 80% de produção e mostra os 20% de reserva do turno', () => {
    render(
      <OccupancyBar
        usedSeconds={12_672}
        capacity={{ daily_hours: 8.8, efficiency: 0.8, daily_seconds: 25_344 }}
        label="Ocupação do dia 01/12/2026"
      />,
    )

    // 3,52 h de 7,04 h = 50% da parte de produção.
    expect(screen.getByRole('meter', { name: 'Ocupação do dia 01/12/2026' })).toHaveAttribute(
      'value',
      '50',
    )
    expect(screen.getByText('Peças 80%')).toBeInTheDocument()
    expect(screen.getByText(/Reserva 20% · 1,76 h/)).toBeInTheDocument()
  })
})
