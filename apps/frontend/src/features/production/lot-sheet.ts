import type { LotConference } from './lot-conference'
import { inPeriod } from './lot-period'
import { type LotSchedule, type Sector, SECTORS } from './lot-schedules-api'

/** Uma linha da planilha de lotes, com a conferência do lote dela. */
export interface LotSheetRow {
  schedule: LotSchedule
  item: LotConference
  /** Primeira linha de um bloco de linhas seguidas do mesmo lote (célula mesclada). */
  first: boolean
  /** Quantas linhas seguidas o bloco do lote ocupa (só na primeira). */
  span: number
}

export interface LotSheet {
  rows: LotSheetRow[]
  /** Setores com algum valor na planilha da linha, na ordem da planilha. */
  sectors: Sector[]
}

export interface LotSheetFilters {
  /** Texto no lote ou no produto. */
  search?: string
  /** Mês da data Usi ("aaaa-mm"); sem valor = todos os meses. */
  month?: string | null
}

/**
 * Monta a planilha de uma linha de produção como foi importada: linhas na
 * ordem original e o lote "mesclado" nas linhas seguidas do mesmo lote.
 */
export function buildLotSheet(
  items: LotConference[],
  line: string,
  { search = '', month = null }: LotSheetFilters = {},
): LotSheet {
  const term = search.trim().toLowerCase()
  const flat = items
    .filter((item) => item.line === line && inPeriod(item.deadline, month, null))
    .flatMap((item) => item.rows.map((schedule) => ({ schedule, item })))
    .filter(
      ({ schedule }) =>
        !term ||
        schedule.lot.toLowerCase().includes(term) ||
        schedule.product.toLowerCase().includes(term),
    )
    .sort((a, b) => a.schedule.source_line - b.schedule.source_line)

  const rows: LotSheetRow[] = []

  for (const entry of flat) {
    const previous = rows.at(-1)
    const head = previous && previous.item.key === entry.item.key ? findHead(rows) : null

    if (head) {
      head.span++
      rows.push({ ...entry, first: false, span: 0 })
    } else {
      rows.push({ ...entry, first: true, span: 1 })
    }
  }

  const sectors = SECTORS.filter((sector) =>
    flat.some(({ schedule }) => Boolean(schedule.sectors[sector]?.raw)),
  )

  return { rows, sectors }
}

function findHead(rows: LotSheetRow[]) {
  for (let index = rows.length - 1; index >= 0; index--) {
    if (rows[index].first) return rows[index]
  }

  return null
}
