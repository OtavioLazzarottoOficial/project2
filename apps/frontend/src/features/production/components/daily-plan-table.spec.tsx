import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeQueueOrder } from '@/test/queue-order'
import { DailyPlanTable } from './daily-plan-table'

describe('DailyPlanTable', () => {
  it('mostra o lote (com a data de programação) de cada OP do plano', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DailyPlanTable
          orders={[
            makeQueueOrder('42047131', '2026-11-30', {
              lot: '1215',
              schedule_date: '2026-12-01',
              product: '9638AN - Cama King',
            }),
          ]}
          referenceDate="2026-11-27"
          capacity={{ daily_hours: 8.8, efficiency: 0.8, daily_seconds: 25_344 }}
          onRegister={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(screen.getByRole('columnheader', { name: 'Lote' })).toBeInTheDocument()

    const row = screen.getByText('9638AN - Cama King').closest('tr')

    expect(row).not.toBeNull()
    expect(within(row as HTMLElement).getByText('1215')).toBeInTheDocument()
    expect(within(row as HTMLElement).getByText('01/12/2026')).toBeInTheDocument()
  })
  it('lista as OPs atrasadas pela data de entrega, fora do plano por capacidade', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DailyPlanTable
          orders={[
            makeQueueOrder('111', '2026-11-23', { product: 'OP atrasada', late: true }),
            makeQueueOrder('222', '2026-12-02', { product: 'OP em dia' }),
          ]}
          referenceDate="2026-11-30"
          capacity={{ daily_hours: 8.8, efficiency: 0.8, daily_seconds: 25_344 }}
          onRegister={vi.fn()}
        />
      </QueryClientProvider>,
    )

    const rows = screen.getAllByRole('row').map((row) => row.textContent ?? '')
    const lateHeader = rows.findIndex((text) => text.includes('Atrasado há 7 dias'))
    const lateOrder = rows.findIndex((text) => text.includes('OP atrasada'))
    const today = rows.findIndex((text) => text.startsWith('Segunda-feira, 30/11/2026'))
    const onTime = rows.findIndex((text) => text.includes('OP em dia'))

    expect(rows.some((text) => text.includes('Total atrasado'))).toBe(true)
    expect(lateHeader).toBeGreaterThan(-1)
    expect(lateHeader).toBeLessThan(lateOrder)
    expect(lateOrder).toBeLessThan(today)
    expect(today).toBeLessThan(onTime)
    expect(rows.filter((text) => text.includes('OP atrasada'))).toHaveLength(1)
  })
})
