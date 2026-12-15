import { Link } from '@tanstack/react-router'
import { CheckCircle2Icon, FileUpIcon, TriangleAlertIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { ApiError, getErrorMessage } from '@/lib/api-client'
import { readCsvFile } from '../decode-csv-file'
import { useImportLotSchedules } from '../lot-schedules-api'
import { importErrorsSchema } from '../production-api'
import {
  isLotScheduleSheet,
  readXlsx,
  sheetLineName,
  sheetToCsv,
  type XlsxSheet,
} from '../xlsx-to-csv'

/**
 * Importa a planilha de lotes de uma linha: o .xlsx inteiro (escolhendo a aba)
 * ou o CSV de uma aba. Reimportar a mesma linha substitui os lotes dela.
 */
export function LotScheduleImport({ lines }: { lines: string[] }) {
  const fileId = useId()
  const lineId = useId()
  const listId = useId()
  const sheetId = useId()
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null)
  const [workbook, setWorkbook] = useState<{ name: string; sheets: XlsxSheet[] } | null>(null)
  const [sheetName, setSheetName] = useState('')
  const [line, setLine] = useState('')
  const [readError, setReadError] = useState<string | null>(null)
  const importSchedules = useImportLotSchedules()

  async function selectFile(list: FileList | null) {
    importSchedules.reset()
    setReadError(null)
    setFile(null)
    setWorkbook(null)
    setSheetName('')

    const selected = list?.[0]

    if (!selected) return

    if (/\.xlsx$/i.test(selected.name)) {
      try {
        const sheets = (await readXlsx(await selected.arrayBuffer())).filter(isLotScheduleSheet)

        if (sheets.length === 0) {
          setReadError('Nenhuma aba da planilha tem o cabeçalho de lotes (colunas "Lote" e "Usi").')
          return
        }

        setWorkbook({ name: selected.name, sheets })
        if (sheets.length === 1) chooseSheet(selected.name, sheets[0])
      } catch {
        setReadError('Não foi possível ler o arquivo .xlsx.')
      }
      return
    }

    if (!/\.csv$/i.test(selected.name)) {
      setReadError('Selecione o arquivo .xlsx da planilha ou o .csv exportado de uma aba.')
      return
    }

    try {
      setFile({ name: selected.name, csv: await readCsvFile(selected) })
    } catch {
      setReadError('Não foi possível ler o arquivo. Verifique se é um CSV válido.')
    }
  }

  function chooseSheet(fileName: string, sheet: XlsxSheet) {
    importSchedules.reset()
    setSheetName(sheet.name)
    setFile({ name: `${fileName} (${sheet.name.trim()})`, csv: sheetToCsv(sheet) })
    if (!line.trim()) setLine(sheetLineName(sheet.name))
  }

  const rowErrors =
    importSchedules.error instanceof ApiError && importSchedules.error.status === 422
      ? importErrorsSchema.safeParse(importSchedules.error.data).data
      : undefined

  return (
    <Card>
      <CardHeader>
        <CardTitle>Importar planilha de lotes</CardTitle>
        <CardDescription>
          Envie a planilha em .xlsx (Arquivo → Fazer download → Microsoft Excel) e escolha a aba da
          linha, ou o .csv de uma aba. Cada aba é uma linha de produção; importar de novo a mesma
          linha substitui os lotes dela.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={fileId}>Planilha (.xlsx ou .csv)</Label>
            <Input
              id={fileId}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => void selectFile(event.target.files)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={lineId}>Linha de produção</Label>
            <Input
              id={lineId}
              list={listId}
              value={line}
              maxLength={120}
              placeholder="Ex.: Linha dos montados (em branco usa o título da planilha)"
              onChange={(event) => setLine(event.target.value)}
            />
            <datalist id={listId}>
              {lines.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </datalist>
          </div>
        </div>

        {workbook && (
          <div className="grid gap-1.5 sm:max-w-sm">
            <Label htmlFor={sheetId}>Aba da planilha</Label>
            <Select
              value={sheetName}
              onValueChange={(name) => {
                const sheet = workbook.sheets.find((item) => item.name === name)

                if (sheet) chooseSheet(workbook.name, sheet)
              }}
            >
              <SelectTrigger id={sheetId} className="w-full">
                <SelectValue placeholder="Escolha a aba da linha" />
              </SelectTrigger>
              <SelectContent>
                {workbook.sheets.map((sheet) => (
                  <SelectItem key={sheet.name} value={sheet.name}>
                    {sheet.name.trim()}
                    {sheet.hidden && ' (oculta)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {readError && <p className="text-sm text-destructive">{readError}</p>}

        {file && (
          <div>
            <Button
              disabled={importSchedules.isPending}
              onClick={() =>
                importSchedules.mutate({ csv: file.csv, line: line.trim(), fileName: file.name })
              }
            >
              <FileUpIcon aria-hidden />
              {importSchedules.isPending ? 'Importando…' : `Importar ${file.name}`}
            </Button>
          </div>
        )}

        {importSchedules.isSuccess && (
          <Alert>
            <CheckCircle2Icon aria-hidden />
            <AlertTitle>Planilha importada: {importSchedules.data.line}</AlertTitle>
            <AlertDescription>
              <p>
                {importSchedules.data.lots} lote(s) em {importSchedules.data.rows} linha(s) da
                planilha.
              </p>
              {importSchedules.data.products &&
                importSchedules.data.products.components_filled > 0 && (
                  <p className="mt-1">
                    Quantidade por produto preenchida em{' '}
                    {importSchedules.data.products.components_filled} peça(s) de{' '}
                    {importSchedules.data.products.products_updated.length} produto(s).
                    {importSchedules.data.products.components_still_missing > 0 &&
                      ` ${importSchedules.data.products.components_still_missing} peça(s) continuam a conferir.`}{' '}
                    <Link to="/produtos" className="font-medium underline underline-offset-4">
                      Ver produtos
                    </Link>
                  </p>
                )}
              {importSchedules.data.warnings.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs">
                  {importSchedules.data.warnings.map((warning) => (
                    <li key={`${warning.line}-${warning.message}`}>
                      Linha {warning.line}: {warning.message}
                    </li>
                  ))}
                </ul>
              )}
            </AlertDescription>
          </Alert>
        )}

        {importSchedules.isError && (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>A planilha não foi importada</AlertTitle>
            <AlertDescription>
              {rowErrors ? (
                <ul className="list-disc pl-5">
                  {rowErrors.errors.map((error) => (
                    <li key={`${error.line}-${error.field}-${error.message}`}>
                      {error.line > 0 && `Linha ${error.line}: `}
                      {error.message}
                    </li>
                  ))}
                </ul>
              ) : (
                getErrorMessage(importSchedules.error)
              )}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  )
}
