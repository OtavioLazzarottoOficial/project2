import { formatClock } from '@repo/shared/format'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { CheckIcon, CopyIcon, PlusIcon, Trash2Icon, TriangleAlertIcon } from 'lucide-react'
import { Fragment, useId, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { machinesQuery } from '@/features/production/production-queries'
import { getErrorMessage } from '@/lib/api-client'
import {
  type ComponentDraft,
  type ComponentField,
  draftFromProduct,
  duplicateComponent,
  emptyComponent,
  readProductDraft,
  totalsByMachine,
} from '../product-draft'
import { type Product, useSaveProduct } from '../products-api'

/** Cadastro e edição do produto com a lista de peças (uma linha por peça e máquina). */
export function ProductEditor({ product }: { product?: Product }) {
  const id = useId()
  const navigate = useNavigate()
  const { data: machines = [] } = useQuery(machinesQuery())
  const [draft, setDraft] = useState(() => draftFromProduct(product))
  const [submitted, setSubmitted] = useState(false)
  const save = useSaveProduct()
  const parsed = readProductDraft(draft)
  const errors = submitted && 'errors' in parsed ? parsed.errors : { rows: {} }
  const editing = Boolean(product)

  function updateRow(key: string, field: ComponentField, value: string) {
    setDraft((current) => ({
      ...current,
      components: current.components.map((row) =>
        row.key === key ? { ...row, [field]: value } : row,
      ),
    }))
  }

  /** O PCP conferiu a peça: tira o aviso do cadastro automático. */
  function clearNote(key: string) {
    setDraft((current) => ({
      ...current,
      components: current.components.map((row) =>
        row.key === key ? { ...row, review_note: '' } : row,
      ),
    }))
  }

  function addRow() {
    const last = draft.components.at(-1)

    setDraft({ ...draft, components: [...draft.components, emptyComponent(last?.machine_id)] })
  }

  function duplicateRow(row: ComponentDraft) {
    const index = draft.components.findIndex((item) => item.key === row.key)
    const components = [...draft.components]

    components.splice(index + 1, 0, duplicateComponent(row))
    setDraft({ ...draft, components })
  }

  function removeRow(key: string) {
    setDraft({ ...draft, components: draft.components.filter((row) => row.key !== key) })
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitted(true)

    if (!('input' in parsed)) {
      toast.error('Confira os campos destacados.')

      return
    }

    save.mutate(
      { ...parsed.input, id: product?.id },
      {
        onSuccess: ({ product: saved }) => {
          toast.success(`Produto ${saved.code} ${editing ? 'atualizado' : 'cadastrado'}.`)
          void navigate({ to: '/produtos' })
        },
      },
    )
  }

  const totals = totalsByMachine(draft.components)
  const toReview = draft.components.filter(
    (row) => row.review_note || !row.quantity_per_product.trim(),
  ).length

  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      <PageHeader
        title={editing ? `Produto ${product?.code}` : 'Novo produto'}
        description="Cadastre as peças que compõem o produto, a máquina em que cada uma é feita e os tempos. Se a peça passa por duas máquinas, use uma linha para cada."
        actions={
          <>
            <Button type="button" variant="outline" asChild>
              <Link to="/produtos">Cancelar</Link>
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Salvando…' : 'Salvar produto'}
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Produto</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-[12rem_1fr_auto] sm:items-start">
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-code`}>Código</Label>
            <Input
              id={`${id}-code`}
              value={draft.code}
              placeholder="9685A"
              aria-invalid={Boolean(errors.code)}
              onChange={(event) => setDraft({ ...draft, code: event.target.value })}
            />
            {errors.code && <p className="text-xs text-destructive">{errors.code}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-name`}>Nome</Label>
            <Input
              id={`${id}-name`}
              value={draft.name}
              placeholder="Cômoda 6 Gavetas Grain Montauk"
              aria-invalid={Boolean(errors.name)}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
          </div>
          <div className="flex items-center gap-2 sm:pt-7">
            <Switch
              id={`${id}-active`}
              checked={draft.active}
              onCheckedChange={(active) => setDraft({ ...draft, active })}
            />
            <Label htmlFor={`${id}-active`}>Ativo</Label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle>Peças ({draft.components.length})</CardTitle>
            <CardDescription>
              Dimensões em mm (C x L x E). Tempos em HH:MM:SS ou segundos; o tempo por peça aceita
              fração (ex.: 19,5).
            </CardDescription>
          </div>
          <Button type="button" variant="outline" onClick={addRow}>
            <PlusIcon aria-hidden />
            Adicionar peça
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4">
          {errors.components && <p className="text-sm text-destructive">{errors.components}</p>}

          {toReview > 0 && (
            <p className="flex items-start gap-2 rounded-md border border-warn-border bg-warn-soft px-3 py-2 text-sm text-warn-fg">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {toReview === 1 ? '1 peça está' : `${toReview} peças estão`} para conferir:
              cadastradas pela importação sem a quantidade por produto ou com um aviso. Preencha a
              quantidade e marque o aviso como conferido.
            </p>
          )}

          <div className="overflow-x-auto rounded-lg border">
            <Table className="min-w-[1200px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-28">Código</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="w-40">Dimensões</TableHead>
                  <TableHead className="w-20">Qtd/produto</TableHead>
                  <TableHead className="w-40">Bitola</TableHead>
                  <TableHead className="w-52">Máquina</TableHead>
                  <TableHead className="w-28">Setup</TableHead>
                  <TableHead className="w-28">Tempo/peça</TableHead>
                  <TableHead className="w-20">Pç/ciclo</TableHead>
                  <TableHead className="w-20">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {draft.components.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={10} className="p-6 text-center text-muted-foreground">
                      Nenhuma peça. Use “Adicionar peça”.
                    </TableCell>
                  </TableRow>
                )}
                {draft.components.map((row, index) => {
                  const rowErrors = errors.rows[row.key] ?? {}
                  const cell = (
                    field: ComponentField,
                    label: string,
                    props: React.ComponentProps<typeof Input> = {},
                  ) => (
                    <TableCell className="align-top">
                      <Input
                        aria-label={`${label} da peça ${index + 1}`}
                        value={row[field]}
                        aria-invalid={Boolean(rowErrors[field])}
                        onChange={(event) => updateRow(row.key, field, event.target.value)}
                        className="h-8"
                        {...props}
                      />
                      {rowErrors[field] && (
                        <p className="mt-1 text-xs text-destructive">{rowErrors[field]}</p>
                      )}
                    </TableCell>
                  )

                  return (
                    <Fragment key={row.key}>
                      <TableRow className={row.review_note ? 'border-b-0' : undefined}>
                        {cell('component_code', 'Código', { placeholder: '691620' })}
                        {cell('component', 'Descrição', { placeholder: 'Travessa Frontal' })}
                        {cell('dimensions', 'Dimensões', { placeholder: '704 x 88 x 33' })}
                        {cell('quantity_per_product', 'Quantidade por produto', {
                          inputMode: 'numeric',
                          placeholder: 'conferir',
                          className: row.quantity_per_product.trim()
                            ? 'h-8'
                            : 'h-8 border-warn-border placeholder:text-warn-fg',
                        })}
                        {cell('gauge', 'Bitola', { placeholder: 'opcional' })}
                        <TableCell className="align-top">
                          <Select
                            value={row.machine_id}
                            onValueChange={(value) => updateRow(row.key, 'machine_id', value)}
                          >
                            <SelectTrigger
                              size="sm"
                              className="w-full"
                              aria-label={`Máquina da peça ${index + 1}`}
                              aria-invalid={Boolean(rowErrors.machine_id)}
                            >
                              <SelectValue placeholder="Escolha" />
                            </SelectTrigger>
                            <SelectContent>
                              {machines.map((machine) => (
                                <SelectItem key={machine.id} value={machine.id}>
                                  {machine.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {rowErrors.machine_id && (
                            <p className="mt-1 text-xs text-destructive">{rowErrors.machine_id}</p>
                          )}
                        </TableCell>
                        {cell('setup', 'Setup', { placeholder: '00:15:00', inputMode: 'decimal' })}
                        {cell('piece', 'Tempo por peça', {
                          placeholder: '00:00:30',
                          inputMode: 'decimal',
                        })}
                        {cell('pieces_per_cycle', 'Peças por ciclo', { inputMode: 'numeric' })}
                        <TableCell className="align-top whitespace-nowrap">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label={`Duplicar peça ${index + 1}`}
                            title="Duplicar"
                            onClick={() => duplicateRow(row)}
                          >
                            <CopyIcon aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label={`Remover peça ${index + 1}`}
                            title="Remover"
                            onClick={() => removeRow(row.key)}
                          >
                            <Trash2Icon aria-hidden />
                          </Button>
                        </TableCell>
                      </TableRow>
                      {row.review_note && (
                        <TableRow className="hover:bg-transparent">
                          <TableCell colSpan={10} className="pt-0">
                            <div className="flex flex-wrap items-center gap-2 rounded-md border border-warn-border bg-warn-soft px-3 py-1.5 text-xs text-warn-fg">
                              <TriangleAlertIcon className="size-3.5 shrink-0" aria-hidden />
                              <span className="flex-1">{row.review_note}</span>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7"
                                onClick={() => clearNote(row.key)}
                              >
                                <CheckIcon aria-hidden />
                                Conferido
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          {totals.length > 0 && (
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="text-muted-foreground">Tempo de máquina por produto:</span>
              {totals.map(({ machine_id, seconds, setup }) => (
                <span key={machine_id} className="rounded-md border px-2 py-0.5 tabular-nums">
                  {machines.find((machine) => machine.id === machine_id)?.name ?? 'Máquina'}:{' '}
                  {formatClock(Math.round(seconds))} + setup {formatClock(Math.round(setup))}
                </span>
              ))}
            </div>
          )}

          {save.error && <p className="text-sm text-destructive">{getErrorMessage(save.error)}</p>}
        </CardContent>
      </Card>
    </form>
  )
}
