import { createFileRoute, Link } from '@tanstack/react-router'
import { CheckCircle2Icon, FileTextIcon, FileUpIcon, TriangleAlertIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { PageHeader } from '@/components/layout/page-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { requireRole } from '@/features/auth/require-role'
import { countDataLines, readCsvFile } from '@/features/production/decode-csv-file'
import { ImportedFilesCard } from '@/features/production/components/imported-files-card'
import { importErrorsSchema } from '@/features/production/production-api'
import { type ImportInput, useImportOrders } from '@/features/production/production-queries'
import { formatFileSize, selectImportFiles } from '@/features/production/select-import-files'
import { ApiError, getErrorMessage } from '@/lib/api-client'
import { CatalogImportSummary } from '@/features/products/components/catalog-import-summary'

export const Route = createFileRoute('/_app/importar')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Importar OPs' },
  component: ImportPage,
})

const CSV_COLUMNS = [
  ['maquina', 'Centro de trabalho (criado se não existir)'],
  ['produto', 'Ex.: 8190 - Espelho 2000x1015mm'],
  ['programacao', 'dd/mm/aaaa'],
  ['lote', 'Número do lote'],
  ['op', 'Número da OP (chave: reimportar atualiza)'],
  ['componente', 'Ex.: 734224 - Montante Lat.'],
  ['dimensoes', 'C x L x E mm'],
  ['m2', 'Opcional — m² do ERP'],
  ['bitola', 'Opcional — resumo da serraria'],
  ['data_entrega', 'dd/mm/aaaa'],
  ['nec', 'Quantidade necessária'],
  ['rea', 'Opcional — realizado no ERP'],
  ['atv_anterior', 'Opcional — peças da atividade anterior'],
  ['pc_ciclo', 'Opcional — padrão 1'],
  ['t_setup', 'HH:MM:SS'],
  ['t_peca', 'HH:MM:SS (aceita 00:00:19,5)'],
] as const

type Selected =
  { kind: 'pdf'; files: File[] } | { kind: 'csv'; name: string; csv: string; lines: number }

function ImportPage() {
  const inputId = useId()
  const [selected, setSelected] = useState<Selected | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  const importOrders = useImportOrders()

  async function selectFiles(list: FileList | null) {
    importOrders.reset()
    setReadError(null)
    setSelected(null)

    const selection = selectImportFiles(Array.from(list ?? []))

    if (!selection) return

    if (selection.kind === 'invalid') {
      setReadError(selection.message)
      return
    }

    if (selection.kind === 'pdf') {
      setSelected(selection)
      return
    }

    try {
      const csv = await readCsvFile(selection.file)
      setSelected({ kind: 'csv', name: selection.file.name, csv, lines: countDataLines(csv) })
    } catch {
      setReadError('Não foi possível ler o arquivo. Verifique se é um CSV válido.')
    }
  }

  function submit() {
    if (!selected) return
    const input: ImportInput =
      selected.kind === 'pdf'
        ? { kind: 'pdf', files: selected.files }
        : { kind: 'csv', csv: selected.csv, fileName: selected.name }
    importOrders.mutate(input)
  }

  const rowErrors =
    importOrders.error instanceof ApiError && importOrders.error.status === 422
      ? importErrorsSchema.safeParse(importOrders.error.data).data
      : undefined
  const canSubmit =
    selected !== null && !importOrders.isPending && (selected.kind === 'pdf' || selected.lines > 0)

  return (
    <>
      <PageHeader
        title="Importar OPs"
        description="Envie o Mapa de Sequenciamento em PDF exportado do ERP. OPs novas entram no fim da fila da máquina; OPs já existentes são atualizadas mantendo a posição e o realizado."
      />

      <Card>
        <CardHeader>
          <CardTitle>Arquivos</CardTitle>
          <CardDescription>
            Selecione vários PDFs de uma vez (um por máquina, de qualquer setor). A máquina é
            identificada pelo próprio PDF e criada se ainda não existir. Se alguma OP tiver erro,
            nada é gravado.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid max-w-md gap-1.5">
            <Label htmlFor={inputId}>Mapa de Sequenciamento (PDF)</Label>
            <Input
              id={inputId}
              type="file"
              multiple
              accept=".pdf,application/pdf,.csv,text/csv"
              onChange={(event) => void selectFiles(event.target.files)}
            />
          </div>

          {readError && <p className="text-sm text-destructive">{readError}</p>}

          {selected?.kind === 'pdf' && (
            <ul className="grid gap-1 text-sm">
              {selected.files.map((file) => (
                <li key={file.name} className="flex items-center gap-2">
                  <FileTextIcon className="size-4 text-muted-foreground" aria-hidden />
                  <span className="font-medium">{file.name}</span>
                  <span className="text-muted-foreground">{formatFileSize(file.size)}</span>
                </li>
              ))}
            </ul>
          )}

          {selected?.kind === 'csv' && (
            <p className="text-sm">
              <span className="font-medium">{selected.name}</span> —{' '}
              {selected.lines.toLocaleString('pt-BR')} linha(s) de OP
            </p>
          )}

          {selected && (
            <div>
              <Button onClick={submit} disabled={!canSubmit}>
                <FileUpIcon aria-hidden />
                {importOrders.isPending
                  ? 'Importando…'
                  : selected.kind === 'pdf' && selected.files.length > 1
                    ? `Importar ${selected.files.length} arquivos`
                    : 'Importar'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {importOrders.isSuccess && (
        <Alert>
          <CheckCircle2Icon aria-hidden />
          <AlertTitle>Importação concluída</AlertTitle>
          <AlertDescription>
            <p>
              {importOrders.data.created} OP(s) criada(s) e {importOrders.data.updated}{' '}
              atualizada(s).
              {importOrders.data.machines_created.length > 0 &&
                ` Máquinas novas: ${importOrders.data.machines_created.join(', ')}.`}
            </p>
            {importOrders.data.files && importOrders.data.files.length > 0 && (
              <div className="mt-2 overflow-x-auto rounded-md border bg-background">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Arquivo</TableHead>
                      <TableHead>Máquina detectada</TableHead>
                      <TableHead className="text-right">OPs</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {importOrders.data.files.map((file) => (
                      <TableRow key={file.name}>
                        <TableCell className="font-medium">{file.name}</TableCell>
                        <TableCell>
                          {file.machines.join(', ')}
                          {file.machines.some((name) =>
                            importOrders.data.machines_created.includes(name),
                          ) && <span className="ml-2 text-xs text-muted-foreground">(nova)</span>}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{file.orders}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {importOrders.data.catalog && (
              <CatalogImportSummary catalog={importOrders.data.catalog} />
            )}
            <p className="mt-1">
              Próximo passo:{' '}
              <Link to="/sequenciamento" className="font-medium underline underline-offset-4">
                revisar a fila e sequenciar
              </Link>
              .
            </p>
          </AlertDescription>
        </Alert>
      )}

      {importOrders.isError && (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden />
          <AlertTitle>Importação rejeitada — nada foi gravado</AlertTitle>
          <AlertDescription>
            {rowErrors
              ? 'Corrija os itens abaixo e envie novamente.'
              : getErrorMessage(importOrders.error)}
          </AlertDescription>
        </Alert>
      )}

      {rowErrors && (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-72">Onde</TableHead>
                <TableHead className="w-40">Campo</TableHead>
                <TableHead>Problema</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rowErrors.errors.map((error, index) => (
                <TableRow key={index}>
                  <TableCell className="tabular-nums">
                    {error.source ?? `Linha ${error.line}`}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{error.field}</TableCell>
                  <TableCell>{error.message}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ImportedFilesCard />

      <Card>
        <CardHeader>
          <CardTitle>Qual arquivo enviar</CardTitle>
          <CardDescription>
            O PDF “Mapa de Sequenciamento” que o ERP gera por centro de trabalho, do jeito que sai
            do sistema (com texto selecionável — PDF escaneado não funciona).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm">
          <p>
            São lidos máquina, data de entrega, produto, programação, lote, OP, componente,
            dimensões, m², atividade anterior, Nec, Rea, PC/Ciclo e tempos. O PDF não traz a bitola
            de cada OP; ao reimportar, a bitola já cadastrada é mantida.
          </p>
          <details className="group">
            <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">
              Alternativa: planilha CSV
            </summary>
            <p className="mt-2 text-muted-foreground">
              Um único CSV com a primeira linha com os nomes das colunas (maiúsculas e acentos são
              ignorados), separado por ponto e vírgula ou vírgula.
            </p>
            <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {CSV_COLUMNS.map(([column, hint]) => (
                <div key={column} className="flex gap-2">
                  <dt className="w-28 shrink-0 font-mono text-xs leading-5">{column}</dt>
                  <dd className="text-muted-foreground">{hint}</dd>
                </div>
              ))}
            </dl>
          </details>
        </CardContent>
      </Card>
    </>
  )
}
