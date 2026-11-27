/**
 * Lê o arquivo exportado do ERP/Excel (RNF-003): tenta UTF-8 e, se houver
 * bytes inválidos, usa Windows-1252 (padrão do Excel em português).
 */
export function decodeCsvBytes(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export async function readCsvFile(file: File): Promise<string> {
  return decodeCsvBytes(await file.arrayBuffer())
}

/** Linhas de dados não vazias (sem o cabeçalho), para a prévia antes de enviar. */
export function countDataLines(csv: string): number {
  return Math.max(0, csv.split(/\r?\n/).filter((line) => line.trim() !== '').length - 1)
}
