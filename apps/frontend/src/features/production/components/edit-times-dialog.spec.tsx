import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { EditOrderTimesDialog } from './edit-times-dialog'

describe('EditOrderTimesDialog', () => {
  it('calcula o tempo por peça (ciclo ÷ peças) e a produção do saldo com os tempos novos', () => {
    const order = makeQueueOrder('42048236', '2026-12-01', {
      component: '734224 - Montante',
      component_code: '734224',
      balance_qty: 100,
      piece_seconds: 20,
      pieces_per_cycle: 1,
      production_seconds: 2000,
    })

    render(
      <QueryClientProvider client={new QueryClient()}>
        <EditOrderTimesDialog order={order} sameComponentCount={2} onClose={vi.fn()} />
      </QueryClientProvider>,
    )

    fireEvent.change(screen.getByLabelText('Tempo de ciclo'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Peças por ciclo'), { target: { value: '2' } })

    // 30 s ÷ 2 = 15 s por peça; 100 peças = 25 min.
    expect(screen.getByText('00:00:15')).toBeInTheDocument()
    expect(screen.getByText('00:25:00')).toBeInTheDocument()
    expect(screen.getByLabelText(/Aplicar também às outras 2 OP\(s\)/)).toBeChecked()
    expect(screen.getByLabelText(/Gravar no banco de tempos/)).toBeChecked()
  })
})
