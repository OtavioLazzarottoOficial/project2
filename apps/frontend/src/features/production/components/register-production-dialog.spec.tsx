import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { RegisterProductionDialog } from './register-production-dialog'

function renderDialog() {
  const order = makeQueueOrder('42047131', '2026-11-30', {
    required_qty: 1000,
    produced_qty: 0,
    balance_qty: 1000,
    piece_seconds: 3,
  })

  render(
    <QueryClientProvider client={new QueryClient()}>
      <RegisterProductionDialog order={order} onClose={vi.fn()} />
    </QueryClientProvider>,
  )
}

describe('RegisterProductionDialog', () => {
  it('mostra quanto falta e o tempo restante ao apontar 800 de 1000', () => {
    renderDialog()

    fireEvent.change(screen.getByLabelText('Quantidade produzida agora'), {
      target: { value: '800' },
    })

    expect(screen.getByText('200 pç')).toBeInTheDocument()
    // 200 × 3 s = 10 min
    expect(screen.getByText('00:10:00')).toBeInTheDocument()
  })

  it('permite corrigir o realizado para um total menor', () => {
    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: 'Corrigir realizado' }))
    fireEvent.change(screen.getByLabelText('Total realizado da OP'), {
      target: { value: '250' },
    })

    expect(screen.getByText('750 pç')).toBeInTheDocument()
    expect(screen.getByText('00:37:30')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Salvar realizado' })).toBeEnabled()
  })
})
