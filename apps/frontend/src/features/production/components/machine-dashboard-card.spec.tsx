import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MachineDashboard } from '../production-api'
import { percent } from '../percent'
import { MachineDashboardCard } from './machine-dashboard-card'

const base: MachineDashboard = {
  machine: { id: 'm1', name: 'PO CNC Bacci Jet 798' },
  pending: {
    orders: 12,
    balance_qty: 1300,
    area_m2: 54.47,
    production_seconds: 25620,
    setup_seconds: 6906,
    late_orders: 2,
    late_balance_qty: 160,
    released: 3,
    partial: 1,
    blocked: 8,
  },
  next_order: {
    id: 'o1',
    number: '42045571',
    product: '8190 - Espelho',
    component: '734224 - Montante Lat. Espelho Palm Groove',
    due_date: '2026-11-12',
    balance_qty: 56,
    late: true,
  },
  next_due_date: '2026-11-12',
  week: {
    from: '2026-11-23',
    to: '2026-11-27',
    orders: 10,
    completed_orders: 4,
    required_qty: 2900,
    produced_qty: 725,
    balance_qty: 2175,
    area_m2: 120.5,
    produced_area_m2: 30.12,
  },
  plan: { workdays: 1.3, finish_date: '2026-11-30', late_orders: 3, first_day_seconds: 25_000 },
  produced_today: 180,
}

async function renderCard(data: MachineDashboard) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <MachineDashboardCard data={data} /> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  render(<RouterProvider router={router} />)
  await screen.findByText(data.machine.name)
}

describe('percent', () => {
  it('arredonda, limita a 100 e trata total zero', () => {
    expect(percent(725, 2900)).toBe(25)
    expect(percent(5, 3)).toBe(100)
    expect(percent(0, 0)).toBe(0)
  })
})

describe('MachineDashboardCard', () => {
  it('mostra o andamento da semana, a fila e a próxima OP', async () => {
    await renderCard(base)

    expect(screen.getByText('2 atrasada(s)')).toBeInTheDocument()
    expect(screen.getByText('Semana 23/11 a 27/11')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '25')
    expect(screen.getByText('725 / 2.900')).toBeInTheDocument()
    expect(screen.getByText('30,12 / 120,50')).toBeInTheDocument()
    expect(screen.getByText('180 pç')).toBeInTheDocument()
    expect(screen.getByText('54,47')).toBeInTheDocument()
    // Produção 25.620 s + setup 6.906 s.
    expect(screen.getByText('0D 09:02:06')).toBeInTheDocument()
    expect(screen.getByText(/734224 - Montante Lat/)).toBeInTheDocument()
    expect(screen.getByText(/Entrega 12\/11\/2026 \(atrasada\)/)).toBeInTheDocument()
    expect(screen.getByText('1,3 dia(s)')).toBeInTheDocument()
    expect(screen.getByText('30/11/2026')).toBeInTheDocument()
    expect(screen.getByText(/3 OP\(s\) previstas para terminar depois/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ver fila/ })).toHaveAttribute(
      'href',
      '/sequenciamento?maquina=m1',
    )
  })

  it('máquina em dia e sem fila', async () => {
    await renderCard({
      ...base,
      pending: { ...base.pending, orders: 0, late_orders: 0, late_balance_qty: 0 },
      next_order: null,
    })

    expect(screen.getByText('Em dia')).toBeInTheDocument()
    expect(screen.getByText('Sem OPs pendentes')).toBeInTheDocument()
    expect(screen.getByText('Fila vazia')).toBeInTheDocument()
  })
})
