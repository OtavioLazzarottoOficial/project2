import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { DayNotesPanel } from './day-notes-panel'

describe('DayNotesPanel', () => {
  it('mostra as observações do dia com as OPs relacionadas e o formulário', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })

    client.setQueryData(['day-notes', 'm1'], {
      notes: [
        {
          id: 'n1',
          machine_id: 'm1',
          date: '2026-12-10',
          kind: 'FALTA',
          text: 'Faltou a peça 734224 do lote 1144',
          order_ids: ['42048236'],
          author_id: 'u1',
          author_name: 'Otávio',
          created_at: '2026-12-08T12:00:00.000Z',
          updated_at: null,
        },
        {
          id: 'n2',
          machine_id: 'm1',
          date: '2026-12-11',
          kind: 'OBS',
          text: 'Outro dia',
          order_ids: [],
          author_id: 'u1',
          author_name: 'Otávio',
          created_at: '2026-12-08T12:00:00.000Z',
          updated_at: null,
        },
      ],
    })

    render(
      <QueryClientProvider client={client}>
        <DayNotesPanel
          machineId="m1"
          date="2026-12-10"
          orders={[
            makeQueueOrder('42048236', '2026-12-10'),
            makeQueueOrder('42047526', '2026-12-10'),
          ]}
        />
      </QueryClientProvider>,
    )

    expect(screen.getByText('Faltou a peça 734224 do lote 1144')).toBeInTheDocument()
    expect(screen.queryByText('Outro dia')).not.toBeInTheDocument()
    // Selo da observação + botão de tipo do formulário.
    expect(screen.getAllByText('Falta')).toHaveLength(2)
    expect(screen.getByText(/Otávio/)).toBeInTheDocument()

    // Formulário: escolher OP relacionada.
    const chip = screen.getByRole('button', { name: '42047526' })

    fireEvent.click(chip)
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Adicionar observação' })).toBeDisabled()
  })
})
