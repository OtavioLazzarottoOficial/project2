/**
 * Leitura mínima de .xlsx no navegador (sem dependências): abre o ZIP, lê as
 * abas e converte uma aba em CSV (";") com os valores já calculados. Datas
 * viram "aaaa-mm-dd" e números inteiros perdem o ".0" do Google Planilhas.
 */

const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

export interface XlsxSheet {
  name: string
  hidden: boolean
  /** Linhas da aba (células vazias = ""). */
  rows: string[][]
}

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(data)
      controller.close()
    },
  }).pipeThrough(new DecompressionStream('deflate-raw'))

  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Entradas do ZIP (nome → bytes descomprimidos sob demanda). */
function readZip(buffer: ArrayBuffer) {
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  let end = -1

  for (let index = bytes.length - 22; index >= Math.max(0, bytes.length - 65_557); index--) {
    if (view.getUint32(index, true) === 0x06054b50) {
      end = index
      break
    }
  }

  if (end < 0) throw new Error('Arquivo não é um .xlsx válido.')

  const count = view.getUint16(end + 10, true)
  let offset = view.getUint32(end + 16, true)
  const entries = new Map<string, () => Promise<Uint8Array>>()
  const decoder = new TextDecoder()

  for (let index = 0; index < count; index++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break

    const method = view.getUint16(offset + 10, true)
    const size = view.getUint32(offset + 20, true)
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const local = view.getUint32(offset + 42, true)
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength))

    entries.set(name, async () => {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const data = bytes.subarray(start, start + size)

      if (method === 0) return data
      if (method === 8) return inflate(data)
      throw new Error(`Compressão não suportada no .xlsx (${method}).`)
    })
    offset += 46 + nameLength + extraLength + commentLength
  }

  return entries
}

function columnIndex(reference: string) {
  const letters = /^[A-Z]+/.exec(reference)?.[0] ?? 'A'

  return [...letters].reduce((total, char) => total * 26 + char.charCodeAt(0) - 64, 0) - 1
}

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57])

function isDateFormat(id: number, code: string | undefined) {
  if (BUILTIN_DATE_FORMATS.has(id)) return true
  if (!code) return false

  const cleaned = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')

  return /[dy]/i.test(cleaned) || /(^|[^h:])m+([^:s]|$)/i.test(cleaned)
}

function serialToIso(serial: number) {
  const date = new Date(Date.UTC(1899, 11, 30) + Math.round(serial * 86_400_000))

  return date.toISOString().slice(0, 10)
}

function formatNumber(raw: string) {
  const value = Number(raw)

  if (!Number.isFinite(value)) return raw
  if (Number.isInteger(value)) return String(value)

  return String(Number(value.toFixed(6))).replace('.', ',')
}

const text = (element: Element) =>
  [...element.getElementsByTagNameNS(MAIN_NS, 't')].map((node) => node.textContent ?? '').join('')

export async function readXlsx(buffer: ArrayBuffer): Promise<XlsxSheet[]> {
  const zip = readZip(buffer)
  const parser = new DOMParser()
  const xml = async (path: string) => {
    const entry = zip.get(path)

    if (!entry) return null

    return parser.parseFromString(new TextDecoder().decode(await entry()), 'application/xml')
  }

  const workbook = await xml('xl/workbook.xml')
  const rels = await xml('xl/_rels/workbook.xml.rels')

  if (!workbook || !rels) throw new Error('Arquivo não é um .xlsx válido.')

  const targets = new Map(
    [...rels.getElementsByTagName('Relationship')].map((rel) => [
      rel.getAttribute('Id') ?? '',
      rel.getAttribute('Target') ?? '',
    ]),
  )
  const shared = await xml('xl/sharedStrings.xml')
  const strings = shared ? [...shared.getElementsByTagNameNS(MAIN_NS, 'si')].map(text) : []
  const styles = await xml('xl/styles.xml')
  const formats = new Map(
    [...(styles?.getElementsByTagNameNS(MAIN_NS, 'numFmt') ?? [])].map((format) => [
      Number(format.getAttribute('numFmtId')),
      format.getAttribute('formatCode') ?? '',
    ]),
  )
  const cellXfs = styles?.getElementsByTagNameNS(MAIN_NS, 'cellXfs')[0]
  const dateStyles = cellXfs
    ? [...cellXfs.getElementsByTagNameNS(MAIN_NS, 'xf')].map((xf) => {
        const id = Number(xf.getAttribute('numFmtId') ?? 0)

        return isDateFormat(id, formats.get(id))
      })
    : []

  const sheets: XlsxSheet[] = []

  for (const sheet of workbook.getElementsByTagNameNS(MAIN_NS, 'sheet')) {
    const target = targets.get(sheet.getAttributeNS(REL_NS, 'id') ?? '') ?? ''
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`
    const document = await xml(path)

    if (!document) continue

    const rows: string[][] = []

    for (const row of document.getElementsByTagNameNS(MAIN_NS, 'row')) {
      const values: string[] = []

      for (const cell of row.getElementsByTagNameNS(MAIN_NS, 'c')) {
        const type = cell.getAttribute('t')
        const raw = cell.getElementsByTagNameNS(MAIN_NS, 'v')[0]?.textContent ?? ''
        let value: string

        if (type === 'inlineStr') value = text(cell)
        else if (type === 's') value = strings[Number(raw)] ?? ''
        else if (type === 'str' || type === 'e') value = raw
        else if (type === 'b') value = raw === '1' ? 'VERDADEIRO' : 'FALSO'
        else if (raw === '') value = ''
        else if (dateStyles[Number(cell.getAttribute('s') ?? 0)]) value = serialToIso(Number(raw))
        else value = formatNumber(raw)

        values[columnIndex(cell.getAttribute('r') ?? '')] = value
      }

      const line = Number(row.getAttribute('r') ?? rows.length + 1) - 1

      while (rows.length < line) rows.push([])
      rows[line] = Array.from(values, (value) => value ?? '')
    }

    sheets.push({
      name: sheet.getAttribute('name') ?? '',
      hidden: sheet.getAttribute('state') === 'hidden',
      rows,
    })
  }

  return sheets
}

const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Aba no formato da planilha de lotes: tem um cabeçalho com "Lote" e "Usi". */
export function isLotScheduleSheet(sheet: XlsxSheet) {
  return sheet.rows.some((row) => {
    const cells = row.map(normalize)

    return cells.includes('lote') && (cells.includes('usi') || cells.includes('usinagem'))
  })
}

/** "linha_Montados " → "Linha montados". */
export function sheetLineName(name: string) {
  const words = name.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()

  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function sheetToCsv(sheet: XlsxSheet) {
  const escape = (value: string) =>
    /[;,"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
  let rows = sheet.rows

  while (rows.length > 0 && rows.at(-1)?.every((value) => value.trim() === '')) {
    rows = rows.slice(0, -1)
  }

  return rows.map((row) => row.map(escape).join(';')).join('\n')
}
