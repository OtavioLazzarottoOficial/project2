import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makePdf } from '../../../test/factories/make-pdf.ts';
import { parseCsv } from '../csv/parse-csv.ts';
import { extractPdfText } from './extract-pdf-text.ts';
import { parseSequencingMap } from './parse-sequencing-map.ts';

/** Texto extraído do PDF de referência (mesmos dados de docs/exemplo-importacao.csv). */
const referencePages = JSON.parse(
  readFileSync(
    new URL(
      '../../../test/fixtures/mapa-sequenciamento-jet-798.pages.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as string[];

const HEADER = [
  'PO CNC Bacci Jet 798',
  'Data Entrega25/11/2026   QNT',
  'Prog -',
  'Lote   OP   Componente   Dimensoes   m2   Qtd',
  'Pendente   Atv.',
  'Anterior   Nec   Rea   Sal   PC/',
  'Ciclo   T.Setup   T. Para 1',
  'PC',
  'T.',
  'Produca',
  'o',
];

const PAGE_HEADER = [
  'quinta-feira, 19 de novembro de',
  '2026',
  'Mapa de Sequenciamento',
  'Referente ao período 01/11/2026 até 27/11/2026',
];

function row(op: string, extra = '') {
  return [
    '9401 - Comoda Dupla 6',
    'Gavetas Harbor |',
    '01/12/2026 -',
    `1201   ${op}   672861 - Trav. Sup. e Inf. Frontal   1489 x 60 x 19`,
    `mm   1,79   20   0,00   20,00   5,00   15,00   1   00:00:01   00:00:10   00:02:30${extra}`,
  ];
}

const toNumber = (value: string | undefined) =>
  value ? String(Number(value.replace(/\./g, '').replace(',', '.'))) : value;

describe('parseSequencingMap', () => {
  it('lê as 31 OPs do mapa de referência com os mesmos valores do CSV de exemplo', () => {
    const { rows, errors } = parseSequencingMap(referencePages, 'jet.pdf');
    const csv = parseCsv(
      readFileSync(
        new URL('../../../../../docs/exemplo-importacao.csv', import.meta.url),
        'utf8',
      ),
    );

    expect(errors).toEqual([]);
    expect(rows).toHaveLength(31);

    const byNumber = new Map(rows.map((item) => [item.values.op, item.values]));

    for (const expected of csv) {
      const actual = byNumber.get(expected.values.op);

      expect(actual, `OP ${expected.values.op}`).toBeDefined();

      for (const [column, value] of Object.entries(actual ?? {})) {
        const numeric = [
          'nec',
          'rea',
          'atv_anterior',
          'm2',
          'pc_ciclo',
        ].includes(column);

        expect(
          numeric ? toNumber(value) : value,
          `${expected.values.op}.${column}`,
        ).toBe(
          numeric ? toNumber(expected.values[column]) : expected.values[column],
        );
      }
    }
  });

  it('recupera a fração de segundo do tempo por peça pelo T. Produção', () => {
    const { rows } = parseSequencingMap(referencePages, 'jet.pdf');

    // PDF mostra 00:00:19, mas 400 peças levam 02:10:00 → 19,5 s.
    expect(
      rows.find((item) => item.values.op === '42047275')?.values.t_peca,
    ).toBe('00:00:19,5');
  });

  it('indica arquivo, página e OP em cada linha', () => {
    const { rows } = parseSequencingMap(referencePages, 'jet.pdf', 10);

    expect(rows[0]).toMatchObject({
      line: 10,
      source: 'jet.pdf, pág. 1, OP 42045571',
    });
    expect(rows.at(-1)).toMatchObject({
      line: 40,
      source: 'jet.pdf, pág. 5, OP 42048228',
    });
  });

  it('continua o grupo quando a tabela passa para a página seguinte', () => {
    const pages = [
      [...HEADER, ...row('1'), ...PAGE_HEADER].join('\n'),
      [...PAGE_HEADER, ...row('2'), '1,79   0   0,00   40,00'].join('\n'),
    ];

    const { rows, errors } = parseSequencingMap(pages, 'mapa.pdf');

    expect(errors).toEqual([]);
    expect(rows.map((item) => item.values)).toEqual([
      expect.objectContaining({
        op: '1',
        maquina: 'PO CNC Bacci Jet 798',
        produto: '9401 - Comoda Dupla 6 Gavetas Harbor',
        data_entrega: '25/11/2026',
        rea: '5,00',
      }),
      expect.objectContaining({
        op: '2',
        maquina: 'PO CNC Bacci Jet 798',
        produto: '9401 - Comoda Dupla 6 Gavetas Harbor',
        data_entrega: '25/11/2026',
      }),
    ]);
  });

  it('converte tempos com dias ("1D 02:00:00") para horas', () => {
    const page = [
      ...HEADER,
      '9401 - Comoda',
      '01/12/2026 -',
      '1201   7   672861 - Trav.   1489 x 60 x 19 mm   1,79   20   0,00   20,00   0,00   20,00   1   1D',
      '02:00:00   00:00:10   00:03:20',
    ].join('\n');

    expect(parseSequencingMap([page], 'mapa.pdf').rows[0].values.t_setup).toBe(
      '26:00:00',
    );
  });

  it('em máquinas LINEAR lê as peças em Qtd Pendente e converte o realizado de metros', () => {
    const page = [
      'PO Furadeira Automatica F400-as',
      'Data Entrega06/11/2026   LINEAR',
      ...HEADER.slice(2),
      '9638BN - Cama King',
      '01/11/2026 -',
      '1118   42041150   683118 - Barra Laminada Queen/king   2032 x 180 x 22',
      'mm   131,67   360   0,00   731,52   0,00   731,52   7   00:24:10   00:00:08   00:51:25',
      '9638BN - Cama King',
      '01/11/2026 -',
      '1118   42049765   683118 - Barra   543 x 180 x 22',
      'mm   20,00   400   0,00   217,20   0,50   216,70   1   00:10:00   00:00:06   00:39:54',
    ].join('\n');

    const { rows, errors } = parseSequencingMap([page], 'f400.pdf');

    expect(errors).toEqual([]);
    // 731,52 m = 360 barras de 2,032 m; 51:25 ÷ 360 = 8,57 s por peça.
    expect(rows[0].values).toMatchObject({
      maquina: 'PO Furadeira Automatica F400-as',
      nec: '360',
      rea: '0',
      t_peca: '00:00:08,57',
    });
    // 0,50 m de 217,20 m (400 peças) ≈ 1 peça; 39:54 = 399 × 6 s.
    expect(rows[1].values).toMatchObject({
      nec: '400',
      rea: '1',
      t_peca: '00:00:06',
    });
  });

  it('aponta a OP cujas colunas não puderam ser lidas', () => {
    const page = [
      ...HEADER,
      '9401 - Comoda',
      '01/12/2026 -',
      '1201   42046485   672861 - Trav.   sem dimensões   1,79',
    ].join('\n');

    const { rows, errors } = parseSequencingMap([page], 'mapa.pdf');

    expect(rows).toEqual([]);
    expect(errors).toEqual([
      expect.objectContaining({
        source: 'mapa.pdf, pág. 1, OP 42046485',
        field: 'linha',
      }),
    ]);
  });
});

describe('extractPdfText', () => {
  it('extrai o texto de cada página de um PDF', async () => {
    const pdf = makePdf([[...HEADER, ...row('1')], [...row('2')]]);

    const pages = await extractPdfText(pdf);
    const { rows, errors } = parseSequencingMap(pages, 'mapa.pdf');

    expect(pages).toHaveLength(2);
    expect(errors).toEqual([]);
    expect(rows.map((item) => item.values.op)).toEqual(['1', '2']);
    expect(rows[0].values.componente).toBe(
      '672861 - Trav. Sup. e Inf. Frontal',
    );
  });
});
