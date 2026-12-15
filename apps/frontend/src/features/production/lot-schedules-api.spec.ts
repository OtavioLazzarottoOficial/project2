import { describe, expect, it } from 'vitest'
import { type LotSchedule, productName, productRows } from './lot-schedules-api'

function row(source_line: number, lot: string, product: string, line = 'Linha desmontado') {
  return {
    id: `${line}-${source_line}-${lot}`,
    line,
    lot,
    product,
    quantity: null,
    sectors: {},
    source_line,
    imported_at: '2026-11-28T22:25:28.860Z',
  } as LotSchedule
}

describe('productRows', () => {
  it('mostra só o produto, sem as cores abaixo dele', () => {
    const result = productRows([
      row(1873, '1115', 'CRIADO MUDO'),
      row(1874, '1115', 'FARMHOUSE BLACK'),
      row(1875, '1115', 'RUSTIC WALNUT'),
      row(1876, '1115', 'DRIFTWOOD'),
    ])

    expect(result.map((item) => item.product)).toEqual(['CRIADO MUDO'])
  })

  it('junta as partes A e B da cômoda num produto só', () => {
    const result = productRows([
      row(218, '563', 'COMODA 6 A'),
      row(219, '563', 'Rustic White'),
      row(223, '563', 'Driftwood'),
      row(224, '563', 'COMODA 6 B'),
      row(225, '563', 'Rustic White'),
      row(50, '517', 'COMODA 6 A'),
      row(56, '517', 'COMODA 6 B'),
      row(116, '531', 'COMODA 6 B'),
    ])

    expect(result.map((item) => [item.lot, item.product])).toEqual([
      ['517', 'COMODA 6'],
      ['531', 'COMODA 6'],
      ['563', 'COMODA 6'],
    ])
  })

  it('mantém produtos com código de item no mesmo lote e lotes diferentes', () => {
    const result = productRows([
      row(4, '1145', '8193174 - Mesa de Cabeceira Pequena Westbrook (TRINI)'),
      row(5, '1145', '8193227 - Mesa de Cabeceira Pequena Westbrook (TRINI)'),
      row(6, '1146', 'CAMA KING (BARRAS)'),
      row(7, '1147', 'CAMA QUEEN (BARRAS)'),
    ])

    expect(result).toHaveLength(4)
  })

  it('tira só a parte A/B do fim do nome', () => {
    expect(productName('COMODA 5 CX B')).toBe('COMODA 5 CX')
    expect(productName('CAMA KING (BARRAS)')).toBe('CAMA KING (BARRAS)')
  })
})
