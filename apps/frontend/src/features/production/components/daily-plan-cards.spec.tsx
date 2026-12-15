import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { DailyPlanCards } from './daily-plan-cards'

describe('DailyPlanCards', () => {
  it('mostra um card por dia e abre o sequenciamento do dia no modal', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DailyPlanCards
          orders={[makeQueueOrder('42047131', '2026-11-30', { product: '9638AN - Cama King' })]}
          referenceDate="2026-11-30"
          capacity={{ daily_hours: 8.8, efficiency: 0.8, daily_seconds: 25_344 }}
          machineName="JET 798"
          onRegister={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Ver sequenciamento de Segunda-feira, 30/11/2026' }),
    )

    const dialog = screen.getByRole('dialog')

    expect(within(dialog).getByText(/JET 798/)).toBeInTheDocument()
    expect(within(dialog).getByText('9638AN - Cama King')).toBeInTheDocument()
  })
  it('mostra o card de atraso pela data de entrega, sem jogar a OP para o plano', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DailyPlanCards
          orders={[
            makeQueueOrder('111', '2026-11-23', { product: 'OP atrasada', late: true }),
            makeQueueOrder('222', '2026-11-30', { product: 'OP em dia' }),
          ]}
          referenceDate="2026-11-30"
          capacity={{ daily_hours: 8.8, efficiency: 0.8, daily_seconds: 25_344 }}
          onRegister={vi.fn()}
        />
      </QueryClientProvider>,
    )

    const late = screen.getByRole('region', { name: 'Sequenciamento atrasado' })

    // Faixa compacta: os dias atrasados só aparecem ao abrir.
    expect(within(late).getByText('1 OP(s) atrasada(s)')).toBeInTheDocument()
    expect(within(late).queryByText('7 dias de atraso')).not.toBeInTheDocument()
    fireEvent.click(within(late).getByRole('button', { name: /Ver dias/ }))
    expect(within(late).getByText('7 dias de atraso')).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Ver sequenciamento de Segunda-feira, 30/11/2026' }),
    )

    const planDialog = screen.getByRole('dialog')

    expect(within(planDialog).getByText('OP em dia')).toBeInTheDocument()
    expect(within(planDialog).queryByText('OP atrasada')).not.toBeInTheDocument()
    fireEvent.keyDown(planDialog, { key: 'Escape' })

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Ver sequenciamento atrasado de Segunda-feira, 23/11/2026',
      }),
    )

    const lateDialog = screen.getByRole('dialog')

    expect(within(lateDialog).getByText('Atrasado há 7 dias')).toBeInTheDocument()
    expect(within(lateDialog).getByText('OP atrasada')).toBeInTheDocument()
    expect(within(lateDialog).getByText('Devia sair')).toBeInTheDocument()
    expect(within(lateDialog).getByText(/7 dias de atraso ·/)).toBeInTheDocument()
  })

  it('encaixa os atrasados nas horas livres ao ligar o botão, mantendo o card de atraso', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DailyPlanCards
          orders={[makeQueueOrder('111', '2026-11-23', { product: 'OP atrasada', late: true })]}
          referenceDate="2026-11-30"
          capacity={{ daily_hours: 8.8, efficiency: 0.8, daily_seconds: 25_344 }}
          onRegister={vi.fn()}
        />
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: /Simular encaixe/ }))

    const late = screen.getByRole('region', { name: 'Sequenciamento atrasado' })

    expect(within(late).getByText('Encaixe: 1 de 1 OP(s)')).toBeInTheDocument()
    // O card do dia mostra a OP atrasada encaixada nele.
    expect(screen.getByText(/1 atrasada\(s\)/)).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Ver sequenciamento de Segunda-feira, 30/11/2026' }),
    )

    expect(within(screen.getByRole('dialog')).getByText('OP atrasada')).toBeInTheDocument()
  })
})
