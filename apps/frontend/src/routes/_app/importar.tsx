import { createFileRoute, Link } from '@tanstack/react-router'
import { CheckCircle2Icon, FileUpIcon, TriangleAlertIcon } from 'lucide-react'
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
import { importErrorsSchema } from '@/features/production/production-api'
import { useImportCsv } from '@/features/production/production-queries'
import { ApiError, getErrorMessage } from '@/lib/api-client'

export const Route = createFileRoute('/_app/importar')({
  beforeLoad: ({ context }) => requireRole(context.auth, 'PCP'),
  staticData: { title: 'Importar OPs' },
  component: ImportPage,
})

const COLUMNS = [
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

function ImportPage() {
  const inputId = useId()
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  const importCsv = useImportCsv()

  async function selectFile(selected: File | undefined) {
    importCsv.reset()
    setReadError(null)
    setFile(null)

    if (!selected) {
      return
    }

    try {
      setFile({ name: selected.name, csv: await readCsvFile(selected) })
    } catch {
      setReadError('Não foi possível ler o arquivo. Verifique se é um CSV válido.')
    }
  }

  const lines = file ? countDataLines(file.csv) : 0
  const rowErrors =
    importCsv.error instanceof ApiError && importCsv.error.status === 422
      ? importErrorsSchema.safeParse(importCsv.error.data).data
      : undefined

  return (
    <>
      <PageHeader
        title="Importar OPs"
        description="Envie o CSV exportado do ERP. OPs novas entram no fim da fila da máquina; OPs já existentes são atualizadas mantendo a posição e o realizado."
      />

      <Card>
        <CardHeader>
          <CardTitle>Arquivo</CardTitle>
          <CardDescription>
            CSV separado por ponto e vírgula (padrão do Excel) ou vírgula. Se alguma linha tiver
            erro, nada é gravado.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid max-w-md gap-1.5">
            <Label htmlFor={inputId}>Arquivo CSV</Label>
            <Input
              id={inputId}
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => void selectFile(event.target.files?.[0])}
            />
          </div>

          {readError && <p className="text-sm text-destructive">{readError}</p>}

          {file && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm">
                <span className="font-medium">{file.name}</span> — {lines.toLocaleString('pt-BR')}{' '}
                linha(s) de OP
              </p>
              <Button
                onClick={() => importCsv.mutate(file.csv)}
                disabled={lines === 0 || importCsv.isPending}
              >
                <FileUpIcon aria-hidden />
                {importCsv.isPending ? 'Importando…' : 'Importar'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {importCsv.isSuccess && (
        <Alert>
          <CheckCircle2Icon aria-hidden />
          <AlertTitle>Importação concluída</AlertTitle>
          <AlertDescription>
            <p>
              {importCsv.data.created} OP(s) criada(s) e {importCsv.data.updated} atualizada(s).
              {importCsv.data.machines_created.length > 0 &&
                ` Máquinas novas: ${importCsv.data.machines_created.join(', ')}.`}
            </p>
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

      {importCsv.isError && (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden />
          <AlertTitle>Importação rejeitada — nada foi gravado</AlertTitle>
          <AlertDescription>
            {rowErrors
              ? 'Corrija as linhas abaixo no arquivo e envie novamente.'
              : getErrorMessage(importCsv.error)}
          </AlertDescription>
        </Alert>
      )}

      {rowErrors && (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Linha</TableHead>
                <TableHead className="w-40">Campo</TableHead>
                <TableHead>Problema</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rowErrors.errors.map((error, index) => (
                <TableRow key={index}>
                  <TableCell className="tabular-nums">{error.line}</TableCell>
                  <TableCell className="font-mono text-xs">{error.field}</TableCell>
                  <TableCell>{error.message}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Layout esperado</CardTitle>
          <CardDescription>
            Primeira linha com os nomes das colunas (maiúsculas e acentos são ignorados). Títulos do
            mapa do ERP, como “T. Para 1 PC” e “PC/Ciclo”, também são aceitos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {COLUMNS.map(([column, hint]) => (
              <div key={column} className="flex gap-2">
                <dt className="w-28 shrink-0 font-mono text-xs leading-5">{column}</dt>
                <dd className="text-muted-foreground">{hint}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </>
  )
}
