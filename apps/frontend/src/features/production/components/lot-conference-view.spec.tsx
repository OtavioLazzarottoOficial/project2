import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { LotConference, LotStatus } from '../lot-conference'
import { LotConferenceView } from './lot-conference-view'

function lot(number: string, status: LotStatus): LotConference {
  return {
    key: `Linha::${number}`,
    line: 'Linha dos montados',
    lot: number,
    products: [`Produto ${number}`],
    quantity: 10,
    target_done: false,
    deadline: null,
    raw_targets: [],
    orders: [],
    finish: null,
    status,
    days: 2,
    machines: [],
    rows: [],
    confirmed: false,
  }
}

describe('LotConferenceView', () => {
  it('mostra o resumo por situação e filtra ao clicar no número', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <LotConferenceView
          items={[lot('1144', 'late'), lot('1145', 'confirmed'), lot('1146', 'done')]}
        />
      </QueryClientProvider>,
    )

    const atrasam = screen.getByRole('button', { name: /Atrasam/ })
    const ok = screen.getByRole('button', { name: /^Ok/ })

    expect(atrasam).toHaveTextContent('1')
    expect(ok).toHaveTextContent('2')
    expect(screen.getByText('Lote 1145')).toBeInTheDocument()

    fireEvent.click(atrasam)

    expect(atrasam).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Lote 1144')).toBeInTheDocument()
    expect(screen.queryByText('Lote 1145')).not.toBeInTheDocument()
  })
})
