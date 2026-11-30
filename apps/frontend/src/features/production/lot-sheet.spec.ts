import { describe, expect, it } from 'vitest'
import type { LotConference } from './lot-conference'
import type { LotSchedule } from './lot-schedules-api'
import { buildLotSheet } from './lot-sheet'

function schedule(lot: string, source_line: number, product: string, usi = ''): LotSchedule {
  return {
    id: `${lot}-${source_line}`,
    line: 'Linha dos montados',
    lot,
    product,
    quantity: 10,
    sectors: {
      otm: { status: 'DONE', date: null, raw: 'ok' },
      usinagem: usi
        ? { status: 'DATE', date: '2026-12-01', raw: usi }
        : { status: 'UNKNOWN', date: null, raw: '' },
    },
    source_line,
    imported_at: '2026-11-28T12:00:00.000Z',
  } as LotSchedule
}

function item(lot: string, rows: LotSchedule[], deadline: string | null = null): LotConference {
  return {
    key: `Linha dos montados::${lot}`,
    line: 'Linha dos montados',
    lot,
    rows,
    deadline,
  } as LotConference
}

describe('buildLotSheet', () => {
  const items = [
    item('1146', [schedule('1146', 6, 'Mesa HARBOR'), schedule('1146', 7, 'Mesa HARBOR 2')]),
    item('1145', [schedule('1145', 4, 'Mesa Westbrook', '1-dez.')], '2026-12-01'),
    item('1300', [schedule('1300', 9, 'Cômoda', '3-fev.')], '2027-02-03'),
  ]

  it('segue a ordem da planilha e mescla as linhas seguidas do mesmo lote', () => {
    const sheet = buildLotSheet(items, 'Linha dos montados')

    expect(sheet.rows.map((row) => [row.schedule.source_line, row.first, row.span])).toEqual([
      [4, true, 1],
      [6, true, 2],
      [7, false, 0],
      [9, true, 1],
    ])
    expect(sheet.sectors).toEqual(['otm', 'usinagem'])
  })

  it('filtra pelo mês da data Usi', () => {
    const february = buildLotSheet(items, 'Linha dos montados', { month: '2027-02' })
    const december = buildLotSheet(items, 'Linha dos montados', { month: '2026-12' })

    expect(february.rows.map((row) => row.schedule.lot)).toEqual(['1300'])
    expect(december.rows.map((row) => row.schedule.lot)).toEqual(['1145'])
  })

  it('filtra por lote ou produto', () => {
    const sheet = buildLotSheet(items, 'Linha dos montados', { search: 'westbrook' })

    expect(sheet.rows.map((row) => row.schedule.lot)).toEqual(['1145'])
  })
})
