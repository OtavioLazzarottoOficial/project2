import { useQuery } from '@tanstack/react-query'
import { FileTextIcon, Trash2Icon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { getErrorMessage } from '@/lib/api-client'
import type { ImportedFile } from '../production-api'
import { importedFilesQuery, useDeleteImportedFile } from '../production-queries'

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const qty = (value: number) => value.toLocaleString('pt-BR')

/** Arquivos já importados, com exclusão do arquivo e das OPs dele. */
export function ImportedFilesCard() {
  const files = useQuery(importedFilesQuery())
  const remove = useDeleteImportedFile()
  const [confirming, setConfirming] = useState<ImportedFile | null>(null)

  function confirmDelete() {
    if (!confirming) return

    remove.mutate(confirming.id, {
      onSuccess: ({ deleted_orders }) => {
        toast.success(
          `${confirming.name} excluído: ${qty(deleted_orders)} OP(s) removida(s) do sequenciamento.`,
        )
        setConfirming(null)
      },
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Arquivos importados</CardTitle>
        <CardDescription>
          Excluir um arquivo apaga as OPs que vieram dele e as tira da fila, do mapa e do painel.
          Uma OP reimportada por um arquivo mais novo pertence ao mais novo.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {files.isLoading && <Skeleton className="h-32 w-full" />}

        {files.isError && (
          <p className="text-sm text-destructive">{getErrorMessage(files.error)}</p>
        )}

        {files.data && files.data.length === 0 && (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Nenhum arquivo importado ainda.
          </p>
        )}

        {files.data && files.data.length > 0 && (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Arquivo</TableHead>
                  <TableHead>Máquina</TableHead>
                  <TableHead>Importado em</TableHead>
                  <TableHead className="text-right">OPs</TableHead>
                  <TableHead className="text-right">Na fila</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {files.data.map((file) => (
                  <TableRow key={file.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <FileTextIcon className="size-4 text-muted-foreground" aria-hidden />
                        <span className="font-medium">{file.name}</span>
                        <Badge variant="outline">{file.kind}</Badge>
                      </div>
                    </TableCell>
                    <TableCell>{file.machines.join(', ') || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {dateTime.format(new Date(file.created_at))}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{qty(file.orders)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {qty(file.pending_orders)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setConfirming(file)}
                        aria-label={`Excluir ${file.name}`}
                      >
                        <Trash2Icon aria-hidden />
                        Excluir
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setConfirming(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir {confirming?.name}?</DialogTitle>
            <DialogDescription>
              {confirming && confirming.orders > 0
                ? `${qty(confirming.orders)} OP(s) deste arquivo serão apagadas e sairão do sequenciamento${
                    confirming.machines.length > 0 ? ` de ${confirming.machines.join(', ')}` : ''
                  }. Essa ação não pode ser desfeita.`
                : 'O arquivo não tem mais OPs (todas foram reimportadas por arquivos mais novos). Só o registro será apagado.'}
            </DialogDescription>
          </DialogHeader>

          {confirming && confirming.orders_with_production > 0 && (
            <p className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {qty(confirming.orders_with_production)} OP(s) já têm produção registrada (
              {qty(confirming.produced_qty)} peças). Os apontamentos delas também serão apagados.
            </p>
          )}

          {remove.isError && (
            <p className="text-sm text-destructive">{getErrorMessage(remove.error)}</p>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirming(null)}
              disabled={remove.isPending}
            >
              Cancelar
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={remove.isPending}>
              <Trash2Icon aria-hidden />
              {remove.isPending ? 'Excluindo…' : 'Excluir arquivo e OPs'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
