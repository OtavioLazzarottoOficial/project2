export interface CsvRow {
  /** Linha do arquivo (1 = cabeçalho). */
  line: number;
  values: Record<string, string>;
}

/** Nomes aceitos além do layout oficial (cabeçalhos como no mapa do ERP). */
const HEADER_ALIASES: Record<string, string> = {
  maquina: 'maquina',
  centro_de_trabalho: 'maquina',
  produto: 'produto',
  programacao: 'programacao',
  prog: 'programacao',
  lote: 'lote',
  op: 'op',
  componente: 'componente',
  dimensoes: 'dimensoes',
  bitola: 'bitola',
  data_entrega: 'data_entrega',
  entrega: 'data_entrega',
  nec: 'nec',
  necessario: 'nec',
  rea: 'rea',
  realizado: 'rea',
  atv_anterior: 'atv_anterior',
  atividade_anterior: 'atv_anterior',
  pc_ciclo: 'pc_ciclo',
  t_setup: 't_setup',
  setup: 't_setup',
  t_peca: 't_peca',
  t_para_1_pc: 't_peca',
};

export function normalizeHeader(header: string) {
  const key = header
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return HEADER_ALIASES[key] ?? key;
}

export function detectDelimiter(firstLine: string) {
  // Vírgulas e pontos e vírgulas dentro de aspas não são separadores.
  const unquoted = firstLine.replace(/"(?:[^"]|"")*"/g, '');
  const semicolons = unquoted.split(';').length;
  const commas = unquoted.split(',').length;

  return semicolons >= commas ? ';' : ',';
}

/** Divide o texto em registros respeitando aspas (campos podem ter quebras de linha). */
export function splitRecords(text: string, delimiter: string) {
  const records: Array<{ line: number; fields: string[] }> = [];
  let fields: string[] = [];
  let field = '';
  let inQuotes = false;
  let line = 1;
  let recordLine = 1;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];

    if (inQuotes) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        if (char === '\n') {
          line++;
        }

        field += char;
      }

      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      fields.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') {
        index++;
      }

      fields.push(field);
      records.push({ line: recordLine, fields });
      fields = [];
      field = '';
      line++;
      recordLine = line;
    } else {
      field += char;
    }
  }

  if (field !== '' || fields.length > 0) {
    fields.push(field);
    records.push({ line: recordLine, fields });
  }

  return records;
}

/**
 * Lê um CSV com cabeçalho (RNF-003): remove BOM, detecta `;` ou `,`,
 * normaliza cabeçalhos e ignora linhas totalmente vazias.
 */
export function parseCsv(text: string): CsvRow[] {
  const content = text.replace(/^﻿/, '');
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  const records = splitRecords(content, detectDelimiter(firstLine));

  if (records.length === 0) {
    return [];
  }

  const headers = records[0].fields.map(normalizeHeader);

  return records
    .slice(1)
    .filter((record) => record.fields.some((value) => value.trim() !== ''))
    .map((record) => ({
      line: record.line,
      values: Object.fromEntries(
        headers.map((header, index) => [
          header,
          (record.fields[index] ?? '').trim(),
        ]),
      ),
    }));
}
