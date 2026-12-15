import { formatClock } from '@repo/shared/format'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { PencilIcon, SearchIcon, TimerIcon, Trash2Icon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { requireRole } from '@/features/auth/require-role'
import { EditProcessTimeDialog } from '@/features/production/components/edit-times-dialog'
import { formatPieceTime } from '@/features/production/format-piece-time'
import {
  PROCESS_TIME_SOURCES,
  type ProcessTime,
  processTimesQuery,
  useDeleteProcessTime,
} from '@/features/production/process-times-api'
import { machinesQuery } from '@/features/production/production-queries'
import { getErrorMessage } from '@/lib/api-client'

export const Route = createFileRoute('/_app/tempos')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Banco de tempos' },
  component: ProcessTimesPage,
})

const ALL = 'todas'

function ProcessTimesPage() {
  const machineId = useId()
  const { data: times, isLoading, error } = useQuery(processTimesQuery())
  const { data: machines = [] } = useQuery(machinesQuery())
  const [machine, setMachine] = useState<string>(ALL)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<ProcessTime | null>(null)
  const remove = useDeleteProcessTime()
  const machineName = (id: string) => machines.find((item) => item.id === id)?.name ?? '—'
  const term = search.trim().toLowerCase()
  const visible = (times ?? [])
    .filter((time) => machine === ALL || time.machine_id === machine)
    .filter(
      (time) =>
        !term ||
        time.component_code.toLowerCase().includes(term) ||
        time.component.toLowerCase().includes(term),
    )
    .sort(
      (a, b) =>
        machineName(a.machine_id).localeCompare(machineName(b.machine_id), 'pt-BR') ||
        a.component_code.localeCompare(b.component_code, 'pt-BR', { numeric: true }),
    )

  function confirmRemove(time: ProcessTime) {
    if (!window.confirm(`Excluir o tempo do componente ${time.component_code} do banco?`)) return

    remove.mutate(time.id, {
      onSuccess: () => toast.success(`Tempo do componente ${time.component_code} excluído.`),
    })
  }

  return (
    <>
      <PageHeader
        title="Banco de tempos"
        description="Setup e ciclo de cada componente por máquina, digitados ou cronometrados pelo PCP. Para cadastrar, use “Editar tempos” no menu ⋯ de uma OP no sequenciamento."
        actions={
          <Button variant="outline" asChild>
            <Link to="/sequenciamento">Ir para o sequenciamento</Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={machineId}>Máquina</Label>
          <Select value={machine} onValueChange={setMachine}>
            <SelectTrigger id={machineId} className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas as máquinas</SelectItem>
              {machines.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="relative w-full sm:w-72">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Buscar componente"
            placeholder="Buscar componente"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      {isLoading && <Skeleton className="h-64 w-full" />}

      {error && (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-destructive">
          {getErrorMessage(error)}
        </p>
      )}

      {times && times.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <TimerIcon className="size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">Comece seu banco de tempos</p>
          <p className="max-w-md text-sm text-muted-foreground">
            No sequenciamento, abra o menu ⋯ de uma OP, escolha “Editar tempos” e marque “Gravar no
            banco de tempos”. O tempo fica salvo aqui por componente e máquina.
          </p>
          <Button asChild>
            <Link to="/sequenciamento">Ir para o sequenciamento</Link>
          </Button>
        </div>
      )}

      {times && times.length > 0 && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Máquina</TableHead>
                <TableHead>Componente</TableHead>
                <TableHead className="text-right">Setup</TableHead>
                <TableHead className="text-right">Ciclo</TableHead>
                <TableHead className="text-right">Pç/ciclo</TableHead>
                <TableHead className="text-right">Por peça</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Observação</TableHead>
                <TableHead>Atualizado</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} className="p-6 text-center text-muted-foreground">
                    Nenhum tempo encontrado.
                  </TableCell>
                </TableRow>
              )}
              {visible.map((time) => (
                <TableRow key={time.id}>
                  <TableCell className="whitespace-nowrap">
                    {machineName(time.machine_id)}
                  </TableCell>
                  <TableCell className="max-w-72">
                    <div className="flex flex-col">
                      <span className="font-mono text-xs">{time.component_code}</span>
                      <span
                        className="truncate text-xs text-muted-foreground"
                        title={time.component}
                      >
                        {time.component}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatClock(time.setup_seconds)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatPieceTime(time.cycle_seconds)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{time.pieces_per_cycle}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatPieceTime(time.piece_seconds)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={time.source === 'CRONOMETRADO' ? 'default' : 'secondary'}>
                      {PROCESS_TIME_SOURCES[time.source]}
                    </Badge>
                  </TableCell>
                  <TableCell
                    className="max-w-56 truncate text-xs text-muted-foreground"
                    title={time.notes ?? ''}
                  >
                    {time.notes ?? '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                    {new Date(time.updated_at).toLocaleDateString('pt-BR')}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      aria-label={`Editar tempo do componente ${time.component_code}`}
                      onClick={() => setEditing(time)}
                    >
                      <PencilIcon aria-hidden />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      aria-label={`Excluir tempo do componente ${time.component_code}`}
                      disabled={remove.isPending}
                      onClick={() => confirmRemove(time)}
                    >
                      <Trash2Icon aria-hidden />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {editing && (
        <EditProcessTimeDialog
          time={editing}
          machineName={machineName(editing.machine_id)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
