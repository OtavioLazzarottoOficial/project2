import type { ColumnDef } from '@tanstack/react-table'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DataTable } from '@/components/data-table/data-table'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'

interface Row {
  id: number
  name: string
}

const columns: ColumnDef<Row>[] = [
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Nome" />,
  },
]

const rows: Row[] = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1,
  name: `Registro ${String(index + 1).padStart(2, '0')}`,
}))

function bodyRows() {
  return within(screen.getAllByRole('rowgroup')[1]).getAllByRole('row')
}

describe('DataTable', () => {
  it('pagina os dados em memória', async () => {
    const user = userEvent.setup()
    render(<DataTable columns={columns} data={rows} />)

    expect(bodyRows()).toHaveLength(10)
    expect(screen.getByText('12 registros')).toBeInTheDocument()
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(bodyRows()).toHaveLength(2)
    expect(screen.getByText('Registro 12')).toBeInTheDocument()
  })

  it('ordena pela coluna', async () => {
    const user = userEvent.setup()
    render(<DataTable columns={columns} data={rows} />)

    await user.click(screen.getByRole('button', { name: 'Nome' }))
    await user.click(screen.getByRole('button', { name: 'Nome' }))
    expect(bodyRows()[0]).toHaveTextContent('Registro 12')
  })

  it('mostra a mensagem de lista vazia', () => {
    render(<DataTable columns={columns} data={[]} emptyMessage="Sem dados." />)
    expect(screen.getByText('Sem dados.')).toBeInTheDocument()
  })
})
