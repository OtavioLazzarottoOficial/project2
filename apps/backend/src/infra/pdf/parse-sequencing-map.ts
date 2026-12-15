import type { ImportRowError } from '../../domain/production/application/errors/import-validation-error.ts';
import type { ImportRow } from '../../domain/production/application/usecases/import-production-orders-usecase.ts';

/**
 * Lê o texto do "Mapa de Sequenciamento" em PDF exportado pelo ERP
 * (ver docs/pdf-layout.md) e devolve as OPs no mesmo formato de linhas
 * da importação por CSV.
 *
 * O PDF não traz a bitola por OP (só o resumo da serraria), então a
 * coluna `bitola` não é preenchida.
 */

const NUMBER = String.raw`-?\d[\d.]*(?:,\d+)?`;
const CLOCK = String.raw`(?:\d+D\s+)?\d{1,3}:\d{2}:\d{2}(?:,\d+)?`;
const MEASURE = String.raw`\d+(?:[.,]\d+)?`;

/** Início de uma linha de OP: "01/11/2026 - 1144 42045571 ". */
const ROW_START = /(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d+)\s+(\d+)\s/g;

/** Linha de OP completa, a partir da data de programação. */
const ROW = new RegExp(
  [
    String.raw`(?<programacao>\d{2}/\d{2}/\d{4})\s*-\s*(?<lote>\d+)`,
    String.raw`(?<op>\d+)`,
    String.raw`(?<componente>\S[\s\S]*?)`,
    String.raw`(?<dimensoes>${MEASURE}\s*x\s*${MEASURE}\s*x\s*${MEASURE}\s*mm)`,
    `(?<m2>${NUMBER})`,
    `(?<qtd_pendente>${NUMBER})`,
    `(?<atv_anterior>${NUMBER})`,
    `(?<nec>${NUMBER})`,
    `(?<rea>${NUMBER})`,
    `(?<sal>${NUMBER})`,
    String.raw`(?<pc_ciclo>\d+)`,
    `(?<t_setup>${CLOCK})`,
    `(?<t_peca>${CLOCK})`,
    `(?<t_producao>${CLOCK})`,
  ].join(String.raw`\s+`),
  'iy',
);

/**
 * Cabeçalho do grupo: nome da máquina na linha anterior a "Data Entrega",
 * seguido da unidade das colunas Nec/Rea/Sal ("QNT" = peças, "LINEAR" = metros).
 */
const GROUP =
  /^[ \t]*(?<machine>\S[^\n]*?)[ \t]*\n\s*Data\s+Entrega\s*(?<due>\d{2}\/\d{2}\/\d{4})(?:[ \t]+(?<unit>[A-Za-z]+))?/gm;

/** Unidade em que Nec, Rea e Sal já vêm em peças. */
const PIECE_UNIT = 'QNT';

/**
 * Textos depois dos quais começa a célula de produto de uma OP: o fim do
 * cabeçalho da tabela ("T. Produção") e o cabeçalho da página.
 */
const PRODUCT_RESET =
  /T\.\s*Produ[cç][aã]\s*o|Referente\s+ao\s+per[ií]odo\s+\d{2}\/\d{2}\/\d{4}\s+at[ée]\s+\d{2}\/\d{2}\/\d{4}|Mapa\s+de\s+Sequenciamento|(?:segunda|ter[cç]a|quarta|quinta|sexta)-feira,[^\n]*\n?\s*\d{4}|(?:s[aá]bado|domingo),[^\n]*\n?\s*\d{4}/gi;

export interface ParsedSequencingMap {
  rows: ImportRow[];
  errors: ImportRowError[];
}

interface Token {
  index: number;
  end: number;
  kind: 'group' | 'reset' | 'row';
  match: RegExpExecArray;
}

function collapse(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

/** Remove o "|" que o ERP coloca no fim de alguns nomes de produto. */
function cleanProduct(text: string) {
  return collapse(text)
    .replace(/(?:\s*\|)+$/, '')
    .trim();
}

/** Converte "1D 05:19:20" em "29:19:20" (a importação espera HH:MM:SS). */
function normalizeClock(text: string) {
  const match = /^(\d+)D\s+(\d+):(\d{2}:\d{2}(?:,\d+)?)$/i.exec(text.trim());

  if (!match) {
    return text.trim();
  }

  const hours = Number(match[1]) * 24 + Number(match[2]);

  return `${String(hours).padStart(2, '0')}:${match[3]}`;
}

function clockSeconds(text: string) {
  const match = /^(\d+):(\d{2}):(\d{2}(?:,\d+)?)$/.exec(normalizeClock(text));

  return match
    ? Number(match[1]) * 3600 +
        Number(match[2]) * 60 +
        Number(match[3].replace(',', '.'))
    : null;
}

function formatClock(seconds: number) {
  const whole = Math.floor(seconds);
  const fraction = Math.round((seconds - whole) * 1000);
  const pad = (value: number) => String(value).padStart(2, '0');
  const clock = `${pad(Math.floor(whole / 3600))}:${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}`;

  return fraction > 0
    ? `${clock},${String(fraction).padStart(3, '0').replace(/0+$/, '')}`
    : clock;
}

/**
 * O PDF mostra o tempo por peça sem a fração de segundo (19,5 s aparece como
 * 00:00:19), mas T. Produção = Saldo × T. para 1 PC é exato. Recupera a fração
 * quando a conta fecha com o valor exibido; senão mantém o valor do PDF.
 */
function exactPieceTime(
  displayed: string,
  production: string,
  balance: string,
) {
  const shown = clockSeconds(displayed);
  const total = clockSeconds(production);
  const quantity = Number(balance.replace(/\./g, '').replace(',', '.'));

  if (shown === null || total === null || !(quantity > 0)) {
    return normalizeClock(displayed);
  }

  for (const decimals of [0, 1, 2, 3]) {
    const factor = 10 ** decimals;
    const candidate = Math.round((total / quantity) * factor) / factor;

    if (
      Math.abs(candidate - shown) < 1 &&
      Math.round(candidate * quantity) === total
    ) {
      return formatClock(candidate);
    }
  }

  return normalizeClock(displayed);
}

function parseNumber(text: string) {
  return Number(text.replace(/\./g, '').replace(',', '.'));
}

/**
 * Quantidades em peças. Em máquinas que não medem em peças (ex.: "LINEAR"),
 * Nec, Rea e Sal vêm em metros e as peças da OP estão em "Qtd Pendente"
 * (é sobre ela que o ERP calcula o T. Produção). O realizado é convertido
 * pela medida de cada peça (Nec ÷ Qtd Pendente).
 */
function pieceQuantities(
  groups: Record<string, string>,
  unit: string | null,
): { nec: string; rea: string; sal: string } {
  const asIs = { nec: groups.nec, rea: groups.rea, sal: groups.sal };

  if (!unit || unit.toUpperCase() === PIECE_UNIT) {
    return asIs;
  }

  const pieces = parseNumber(groups.qtd_pendente);
  const measure = parseNumber(groups.nec);
  const produced = parseNumber(groups.rea);

  if (!(pieces > 0) || !Number.isInteger(pieces) || !(measure > 0)) {
    return asIs;
  }

  const producedPieces = Math.min(
    pieces,
    Math.max(0, Math.round((produced * pieces) / measure)),
  );

  return {
    nec: String(pieces),
    rea: String(producedPieces),
    sal: String(pieces - producedPieces),
  };
}

function tokenize(page: string): Token[] {
  const tokens: Token[] = [];

  for (const match of page.matchAll(GROUP)) {
    tokens.push({
      index: match.index,
      end: match.index + match[0].length,
      kind: 'group',
      match,
    });
  }

  for (const match of page.matchAll(PRODUCT_RESET)) {
    tokens.push({
      index: match.index,
      end: match.index + match[0].length,
      kind: 'reset',
      match,
    });
  }

  for (const match of page.matchAll(ROW_START)) {
    ROW.lastIndex = match.index;
    const row = ROW.exec(page) ?? match;

    tokens.push({
      index: match.index,
      end: match.index + row[0].length,
      kind: 'row',
      match: row,
    });
  }

  return tokens.sort((a, b) => a.index - b.index);
}

/**
 * @param pages texto de cada página (ver extractPdfText)
 * @param fileName nome do arquivo, usado para indicar onde está cada erro
 * @param firstLine número da primeira OP (para numerar várias importações juntas)
 */
export function parseSequencingMap(
  pages: string[],
  fileName: string,
  firstLine = 1,
): ParsedSequencingMap {
  const rows: ImportRow[] = [];
  const errors: ImportRowError[] = [];
  let machine: string | null = null;
  let dueDate: string | null = null;
  let unit: string | null = null;
  let line = firstLine;

  pages.forEach((page, pageIndex) => {
    let productStart = 0;

    for (const token of tokenize(page)) {
      if (token.index < productStart && token.kind !== 'row') {
        continue;
      }

      if (token.kind === 'group') {
        machine = collapse(token.match.groups?.machine ?? '');
        dueDate = token.match.groups?.due ?? null;
        unit = token.match.groups?.unit ?? null;
        productStart = token.end;

        continue;
      }

      if (token.kind === 'reset') {
        productStart = Math.max(productStart, token.end);

        continue;
      }

      const op = token.match.groups?.op ?? token.match[3];
      const source = `${fileName}, pág. ${pageIndex + 1}, OP ${op}`;
      const groups = token.match.groups;

      if (!groups?.t_producao) {
        errors.push({
          line,
          source,
          field: 'linha',
          message:
            'Não foi possível ler as colunas desta OP no PDF. Confira se o arquivo é o Mapa de Sequenciamento do ERP.',
        });
        line++;

        continue;
      }

      if (!machine || !dueDate) {
        errors.push({
          line,
          source,
          field: 'maquina',
          message:
            'OP fora de um grupo "Data Entrega": máquina e data de entrega não encontradas.',
        });
        line++;
        productStart = token.end;

        continue;
      }

      const quantities = pieceQuantities(groups, unit);

      rows.push({
        line,
        source,
        values: {
          maquina: machine,
          produto: cleanProduct(page.slice(productStart, token.index)),
          programacao: groups.programacao,
          lote: groups.lote,
          op: groups.op,
          componente: collapse(groups.componente),
          dimensoes: collapse(groups.dimensoes),
          m2: groups.m2,
          data_entrega: dueDate,
          nec: quantities.nec,
          rea: quantities.rea,
          atv_anterior: groups.atv_anterior,
          pc_ciclo: groups.pc_ciclo,
          t_setup: normalizeClock(groups.t_setup),
          t_peca: exactPieceTime(
            groups.t_peca,
            groups.t_producao,
            quantities.sal,
          ),
        },
      });
      line++;
      productStart = token.end;
    }
  });

  return { rows, errors };
}
