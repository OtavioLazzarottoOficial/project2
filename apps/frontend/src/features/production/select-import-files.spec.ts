import { describe, expect, it } from 'vitest'
import { formatFileSize, selectImportFiles } from './select-import-files'

const file = (name: string, type = '') => new File(['x'], name, { type })

describe('selectImportFiles', () => {
  it('aceita um ou mais PDFs (um por máquina)', () => {
    const files = [file('Jet 798.pdf', 'application/pdf'), file('ARTIST.PDF')]

    expect(selectImportFiles(files)).toEqual({ kind: 'pdf', files })
  })

  it('aceita um único CSV como alternativa', () => {
    const csv = file('ops.csv')

    expect(selectImportFiles([csv])).toEqual({ kind: 'csv', file: csv })
  })

  it('recusa misturar PDF e CSV, vários CSVs ou outros formatos', () => {
    expect(selectImportFiles([file('a.pdf'), file('b.csv')])).toMatchObject({ kind: 'invalid' })
    expect(selectImportFiles([file('a.csv'), file('b.csv')])).toMatchObject({ kind: 'invalid' })
    expect(selectImportFiles([file('mapa.xlsx')])).toMatchObject({ kind: 'invalid' })
  })

  it('nada selecionado', () => {
    expect(selectImportFiles([])).toBeNull()
  })
})

describe('formatFileSize', () => {
  it('mostra kB e MB em pt-BR', () => {
    expect(formatFileSize(366_100)).toBe('358 kB')
    expect(formatFileSize(3 * 1024 * 1024 + 300_000)).toBe('3,3 MB')
  })
})
