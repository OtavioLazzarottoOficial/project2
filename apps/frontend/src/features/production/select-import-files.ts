export type ImportSelection =
  | { kind: 'pdf'; files: File[] }
  | { kind: 'csv'; file: File }
  | { kind: 'invalid'; message: string }

const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
const isCsv = (file: File) => file.type === 'text/csv' || /\.csv$/i.test(file.name)

/**
 * Formatos aceitos: um ou mais "Mapa de Sequenciamento" em PDF (um por
 * máquina) ou, como alternativa, um único CSV no layout de colunas.
 */
export function selectImportFiles(files: File[]): ImportSelection | null {
  if (files.length === 0) return null

  if (files.every(isPdf)) return { kind: 'pdf', files }

  if (files.length === 1 && isCsv(files[0])) return { kind: 'csv', file: files[0] }

  if (files.some(isCsv) && files.length > 1) {
    return {
      kind: 'invalid',
      message: 'Envie os PDFs do ERP ou um único CSV, sem misturar os dois.',
    }
  }

  return {
    kind: 'invalid',
    message: 'Formato não aceito. Envie o Mapa de Sequenciamento em PDF exportado do ERP.',
  }
}

export function formatFileSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('pt-BR')} kB`
    : `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
}
