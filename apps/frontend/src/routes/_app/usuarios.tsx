import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { PencilIcon, PlusIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable } from '@/components/data-table/data-table'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { requireRole } from '@/features/auth/require-role'
import { machinesQuery } from '@/features/production/production-queries'
import { UserFormDialog } from '@/features/users/user-form-dialog'
import { usersQuery, type User } from '@/features/users/users-api'

export const Route = createFileRoute('/_app/usuarios')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Usuários' },
  component: UsersPage,
})

function UsersPage() {
  const { data: users = [], isLoading } = useQuery(usersQuery())
  const { data: machines = [] } = useQuery(machinesQuery())
  const [target, setTarget] = useState<User | 'new' | null>(null)

  const columns = useMemo<ColumnDef<User>[]>(() => {
    const machineName = (id: string | null) =>
      machines.find((machine) => machine.id === id)?.name ?? '—'

    return [
      {
        accessorKey: 'name',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Nome" />,
      },
      { accessorKey: 'email', header: 'E-mail' },
      {
        accessorKey: 'role',
        header: 'Papel',
        cell: ({ row }) => (row.original.role === 'PCP' ? 'PCP' : 'Operador'),
      },
      {
        id: 'machine',
        header: 'Máquina',
        cell: ({ row }) => machineName(row.original.machine_id),
      },
      {
        accessorKey: 'active',
        header: 'Situação',
        cell: ({ row }) =>
          row.original.active ? (
            <Badge variant="secondary">Ativo</Badge>
          ) : (
            <Badge variant="outline">Inativo</Badge>
          ),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">Ações</span>,
        cell: ({ row }) => (
          <Button size="sm" variant="ghost" onClick={() => setTarget(row.original)}>
            <PencilIcon aria-hidden />
            Editar
          </Button>
        ),
      },
    ]
  }, [machines])

  return (
    <>
      <PageHeader
        title="Usuários"
        description="Quem acessa o sistema. Operadores precisam estar vinculados a uma máquina."
        actions={
          <Button onClick={() => setTarget('new')}>
            <PlusIcon aria-hidden />
            Novo usuário
          </Button>
        }
      />
      <DataTable columns={columns} data={users} isLoading={isLoading} />
      <UserFormDialog target={target} onClose={() => setTarget(null)} />
    </>
  )
}
