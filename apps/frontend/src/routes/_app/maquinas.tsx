import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { PencilIcon, PlusIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { requireRole } from '@/features/auth/require-role'
import type { Machine } from '@/features/production/production-api'
import {
  machinesQuery,
  useCreateMachine,
  useRenameMachine,
} from '@/features/production/production-queries'

export const Route = createFileRoute('/_app/maquinas')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Máquinas' },
  component: MachinesPage,
})

function MachinesPage() {
  const inputId = useId()
  const [name, setName] = useState('')
  const { data: machines, isLoading } = useQuery(machinesQuery())
  const create = useCreateMachine()

  function submit(event: React.FormEvent) {
    event.preventDefault()

    if (!name.trim()) {
      return
    }

    create.mutate(name, {
      onSuccess: ({ machine }) => {
        toast.success(`Máquina "${machine.name}" cadastrada.`)
        setName('')
      },
    })
  }

  return (
    <>
      <PageHeader
        title="Máquinas"
        description="Centros de trabalho. São criados automaticamente na importação; cadastre aqui para vincular operadores antes."
      />

      <Card>
        <CardHeader>
          <CardTitle>Nova máquina</CardTitle>
          <CardDescription>
            Use o mesmo nome que vem na coluna “maquina” do CSV do ERP.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-72 gap-1.5">
              <Label htmlFor={inputId}>Nome</Label>
              <Input
                id={inputId}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex.: PO CNC Bacci Jet 798"
              />
            </div>
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              <PlusIcon aria-hidden />
              Cadastrar
            </Button>
          </form>
        </CardContent>
      </Card>

      {isLoading && <Skeleton className="h-32 w-full" />}

      {machines && machines.length === 0 && (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          Nenhuma máquina cadastrada.
        </p>
      )}

      {machines && machines.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {machines.map((machine) => (
            <MachineRow key={machine.id} machine={machine} />
          ))}
        </ul>
      )}
    </>
  )
}

function MachineRow({ machine }: { machine: Machine }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(machine.name)
  const rename = useRenameMachine()

  function save(event: React.FormEvent) {
    event.preventDefault()

    rename.mutate(
      { id: machine.id, name },
      {
        onSuccess: () => {
          toast.success('Nome atualizado.')
          setEditing(false)
        },
      },
    )
  }

  if (editing) {
    return (
      <li className="p-3">
        <form onSubmit={save} className="flex flex-wrap items-center gap-2">
          <Input
            aria-label={`Novo nome de ${machine.name}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="max-w-sm"
          />
          <Button type="submit" size="sm" disabled={!name.trim() || rename.isPending}>
            Salvar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setName(machine.name)
              setEditing(false)
            }}
          >
            Cancelar
          </Button>
        </form>
      </li>
    )
  }

  return (
    <li className="flex items-center justify-between gap-2 p-3">
      <span className="font-medium">{machine.name}</span>
      <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
        <PencilIcon aria-hidden />
        Renomear
      </Button>
    </li>
  )
}
