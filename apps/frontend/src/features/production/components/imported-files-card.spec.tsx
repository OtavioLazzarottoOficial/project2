import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ImportedFilesCard } from './imported-files-card'

const file = {
  id: 'f1',
  name: 'PO CNC Bacci Jet 798 (2).pdf',
  kind: 'PDF',
  machines: ['PO CNC Bacci Jet 798'],
  created_at: '2026-11-27T21:00:00.000Z',
  orders: 31,
  pending_orders: 30,
  orders_with_production: 2,
  produced_qty: 74,
}

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ImportedFilesCard', () => {
  it('lista os arquivos e exclui um depois de confirmar', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi.fn(async (_url: URL, init?: RequestInit) => {
      if (init?.method === 'DELETE') return json({ deleted_orders: 31 })
      return json({ files: [file] })
    })
    vi.stubGlobal('fetch', fetchSpy)

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ImportedFilesCard />
      </QueryClientProvider>,
    )

    expect(await screen.findByText(file.name)).toBeInTheDocument()
    expect(screen.getByText('PO CNC Bacci Jet 798')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: `Excluir ${file.name}` }))

    const dialog = await screen.findByRole('dialog')

    expect(within(dialog).getByText(/31 OP\(s\) deste arquivo serão apagadas/)).toBeInTheDocument()
    expect(within(dialog).getByText(/2 OP\(s\) já têm produção registrada/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: /Excluir arquivo e OPs/ }))

    const deleteCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'DELETE')

    expect(String(deleteCall?.[0])).toMatch(/\/imports\/f1$/)
  })
})
