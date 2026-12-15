import {
  LOT_PATTERN,
  type LotScheduleRow,
} from '../../domain/production/application/usecases/import-lot-schedules-usecase.ts';
import type {
  Sector,
  SectorTarget,
  SectorTargets,
} from '../../domain/production/enterprise/lot-schedule.ts';
import { SECTORS } from '../../domain/production/enterprise/lot-schedule.ts';
import type { CalendarDate } from '../../domain/production/enterprise/object-values/calendar-date.ts';
import { detectDelimiter, splitRecords } from './parse-csv.ts';

export interface LotScheduleWarning {
  line: number;
  message: string;
}

export interface ParsedLotSchedule {
  /** Título encontrado na planilha (ex.: "Linha dos montados"). */
  detected_line: string | null;
  rows: LotScheduleRow[];
  warnings: LotScheduleWarning[];
}

type Column = 'product' | 'lot' | 'quantity' | Sector;

/** Cabeçalhos da planilha (normalizados) → coluna. Vale a primeira ocorrência. */
const HEADERS: Record<string, Column> = {
  produto: 'product',
  lote: 'lot',
  qtd: 'quantity',
  quantidade: 'quantity',
  planej: 'quantity',
  otm: 'otm',
  pre_corte: 'pre_corte',
  precorte: 'pre_corte',
  usi: 'usinagem',
  usinagem: 'usinagem',
  lix: 'lixacao',
  lixa: 'lixacao',
  lixacao: 'lixacao',
  mont: 'montagem',
  montagem: 'montagem',
  pint: 'pintura',
  pintura: 'pintura',
  ebm_real: 'embalagem',
  emb_real: 'embalagem',
  embalagem: 'embalagem',
};

const MONTHS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];
/** Produto com código de item no início ("8193227 - Mesa…", "940224MI - Comoda…"). */
const ITEM_CODE = /^\d{5,}[A-Z]*\s*-/i;
const UNKNOWN: SectorTarget = { status: 'UNKNOWN', date: null, raw: '' };

function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function iso(year: number, month: number, day: number): CalendarDate | null {
  const date = new Date(Date.UTC(year, month - 1, day));

  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    return null;

  return date.toISOString().slice(0, 10);
}

const toTime = (date: CalendarDate) => Date.parse(`${date}T00:00:00Z`);

/** Dia e mês sem ano: usa o ano que deixa a data mais perto da referência. */
function nearestYear(day: number, month: number, reference: CalendarDate) {
  const year = Number(reference.slice(0, 4));
  const candidates = [year - 1, year, year + 1]
    .map((candidate) => iso(candidate, month, day))
    .filter((date): date is CalendarDate => date !== null);

  if (candidates.length === 0) return null;

  return candidates.reduce((best, date) =>
    Math.abs(toTime(date) - toTime(reference)) <
    Math.abs(toTime(best) - toTime(reference))
      ? date
      : best,
  );
}

interface ParsedCell {
  target: SectorTarget;
  /** "17 e 18": só o dia (o último); o mês vem das datas vizinhas da linha. */
  day_only?: number;
}

function parseCell(raw: string, reference: CalendarDate): ParsedCell {
  const text = raw.trim();
  const lower = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  if (!text) return { target: UNKNOWN };
  if (/^ok\b/.test(lower))
    return { target: { status: 'DONE', date: null, raw: text } };

  const unknown = { target: { ...UNKNOWN, raw: text } };
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lower);

  if (match) {
    const date = iso(Number(match[1]), Number(match[2]), Number(match[3]));

    return date ? { target: { status: 'DATE', date, raw: text } } : unknown;
  }

  match = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(lower);

  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = match[3]
      ? Number(match[3].length === 2 ? `20${match[3]}` : match[3])
      : null;
    const date = year
      ? iso(year, month, day)
      : nearestYear(day, month, reference);

    return date ? { target: { status: 'DATE', date, raw: text } } : unknown;
  }

  match =
    /^(\d{1,2})\s*[-/ ]\s*([a-z]{3})[a-z]*\.?(?:\s*[-/ ]\s*(\d{4}))?$/.exec(
      lower,
    );

  if (match && MONTHS.includes(match[2])) {
    const day = Number(match[1]);
    const month = MONTHS.indexOf(match[2]) + 1;
    const date = match[3]
      ? iso(Number(match[3]), month, day)
      : nearestYear(day, month, reference);

    return date ? { target: { status: 'DATE', date, raw: text } } : unknown;
  }

  match = /^(\d{1,2})(?:\s*(?:e|a|,|-)\s*(\d{1,2}))+$/.exec(lower);

  if (match) {
    const days = lower.match(/\d{1,2}/g)?.map(Number) ?? [];
    const day = days.at(-1);

    if (day && day <= 31)
      return { target: { ...UNKNOWN, raw: text }, day_only: day };
  }

  return unknown;
}

function addMonth(year: number, month: number, delta: number) {
  const total = year * 12 + (month - 1) + delta;

  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
}

/** Resolve "17 e 18" com o mês da data anterior (ou seguinte) da mesma linha. */
function resolveDayOnly(cells: Array<[Sector, ParsedCell]>) {
  cells.forEach(([, cell], index) => {
    if (!cell.day_only) return;

    const previous = cells
      .slice(0, index)
      .reverse()
      .find(([, other]) => other.target.date)?.[1].target.date;
    const next = cells
      .slice(index + 1)
      .find(([, other]) => other.target.date)?.[1].target.date;
    const base = previous ?? next;

    if (!base) return;

    let { year, month } = {
      year: Number(base.slice(0, 4)),
      month: Number(base.slice(5, 7)),
    };
    let date = iso(year, month, cell.day_only);

    if (previous && date && date < previous) {
      ({ year, month } = addMonth(year, month, 1));
      date = iso(year, month, cell.day_only);
    } else if (!previous && date && next && date > next) {
      ({ year, month } = addMonth(year, month, -1));
      date = iso(year, month, cell.day_only);
    }

    if (date) cell.target = { status: 'DATE', date, raw: cell.target.raw };
  });
}

function detectLineTitle(fields: string[]) {
  for (const field of fields) {
    const match = /linha\s+d[aeo]s?\s+.+$/i.exec(field.trim());

    if (match) {
      const title = match[0].trim().toLowerCase();

      return title.charAt(0).toUpperCase() + title.slice(1);
    }
  }

  return null;
}

/**
 * Lê o CSV exportado da planilha de lotes (Google Planilhas/Excel). Cada bloco
 * (mês) tem seu cabeçalho com "Lote" e "Usi"; linhas sem lote logo abaixo de
 * um lote (célula mesclada) herdam o lote de cima; produtos "(EXCLUIDO)" são
 * ignorados. Datas sem ano ("25-nov.") usam o ano mais perto de `reference`.
 */
export function parseLotSchedule(
  text: string,
  reference: CalendarDate,
): ParsedLotSchedule {
  const content = text.replace(/^﻿/, '');
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  const records = splitRecords(content, detectDelimiter(firstLine));
  const rows: LotScheduleRow[] = [];
  const warnings: LotScheduleWarning[] = [];
  let detected_line: string | null = null;
  let columns: Partial<Record<Column, number>> | null = null;
  /** Último produto lido; `colors` = a linha anterior foi uma cor dele. */
  let previous: { lots: string[]; index: number; colors: boolean } | null =
    null;

  records.forEach((record, index) => {
    const fields = record.fields.map((field) => field.trim());
    const normalized = fields.map(normalize);

    detected_line ??= detectLineTitle(fields);

    if (
      normalized.includes('lote') &&
      normalized.some((value) => HEADERS[value] === 'usinagem')
    ) {
      columns = {};
      normalized.forEach((value, position) => {
        const column = HEADERS[value];

        if (column && columns && columns[column] === undefined)
          columns[column] = position;
      });
      previous = null;
      return;
    }

    if (!columns) return;

    const current: Partial<Record<Column, number>> = columns;
    const cell = (column: Column) => {
      const position = current[column];

      return position === undefined ? '' : (fields[position] ?? '');
    };
    const product = cell('product');
    const lotCell = cell('lot');

    if (!product && !lotCell) return;
    if (normalize(product).includes('excluido')) {
      // As cores logo abaixo de um produto excluído também saem.
      previous = { lots: [], index, colors: true };
      return;
    }

    const sectorCells = SECTORS.filter(
      (sector) => current[sector] !== undefined,
    ).map((sector) => [sector, cell(sector)] as const);
    const hasSectorValues = sectorCells.some(([, value]) => value !== '');
    // "1125/1126" ou "721 e 743": mais de um lote na mesma linha.
    let lots = /^\d+(\s*(?:\/|e)\s*\d+)*$/i.test(lotCell)
      ? lotCell.split(/\s*(?:\/|e)\s*/i)
      : [];
    const sameRun =
      previous !== null && previous.index === index - 1 && Boolean(product);

    if (lots.length === 0) {
      // Linhas sem lote logo abaixo de um produto sem código de item são as
      // cores dele ("Farmhouse Black", "Rustic Walnut"): não viram linha do lote.
      if (previous && sameRun && !ITEM_CODE.test(product)) {
        previous = { ...previous, index, colors: true };
        return;
      }

      if (
        previous &&
        previous.lots.length > 0 &&
        previous.index === index - 1 &&
        product &&
        hasSectorValues
      ) {
        lots = previous.lots;
      } else {
        if (product && hasSectorValues) {
          warnings.push({
            line: record.line,
            message: `"${product}" está sem lote e foi ignorado.`,
          });
        }

        return;
      }
    }

    // Cor com o número do lote digitado nela ("Rustic Walnut | 743") no meio
    // das cores do produto de cima, que já tem esse lote.
    if (
      previous &&
      sameRun &&
      previous.colors &&
      !ITEM_CODE.test(product) &&
      lots.every((lot) => previous?.lots.includes(lot))
    ) {
      previous = { ...previous, index };
      return;
    }

    const invalid = lots.filter((lot) => !LOT_PATTERN.test(lot));

    if (invalid.length > 0) {
      warnings.push({
        line: record.line,
        message: `"${product || lotCell}": lote "${invalid.join('/')}" inválido (precisa ter de 3 a 8 dígitos); a linha foi ignorada.`,
      });
      previous = null;
      return;
    }

    const parsed = sectorCells.map(
      ([sector, value]) =>
        [sector, parseCell(value, reference)] as [Sector, ParsedCell],
    );

    resolveDayOnly(parsed);

    const sectors: SectorTargets = {};

    for (const [sector, value] of parsed) sectors[sector] = value.target;

    const usinagem = sectors.usinagem;

    if (usinagem?.status === 'UNKNOWN' && usinagem.raw) {
      warnings.push({
        line: record.line,
        message: `Lote ${lots.join('/')}: "${usinagem.raw}" na coluna Usi não é uma data; o lote ficou sem prazo de usinagem.`,
      });
    }

    const quantityDigits = cell('quantity').replace(/\./g, '');

    rows.push({
      source_line: record.line,
      lots,
      product: product || `Lote ${lots.join('/')}`,
      quantity: /^\d+$/.test(quantityDigits) ? Number(quantityDigits) : null,
      sectors,
    });
    previous = { lots, index, colors: false };
  });

  return { detected_line, rows, warnings };
}
