import { describe, expect, it } from 'vitest';
import { parseLotSchedule } from './parse-lot-schedule.ts';

/** Como o Google Planilhas exporta a "Linha dos montados" (células mescladas ficam vazias). */
const MONTADOS = [
  'NOVEMBRO - LINHA DOS MONTADOS,,,,,,,,,',
  'Produto,Lote,M2,QTD,Emb.,OTM,Pre Corte,Usi,lix,EBM Real',
  '0960324 - Criado Mudo 1 Gaveta Montauk - Cor Driftwood,1140,13,170,163,ok,ok,ok,ok,ok',
  '8193174 - Mesa de Cabeceira Pequena Westbrook (TRINI),1145,-,25,25,ok,ok,ok,ok,18-nov.',
  '8193227 - Mesa de Cabeceira Pequena Westbrook (TRINI),,-,8,8,ok,ok,ok,#VALUE!,18-nov.',
  '8192101 - Mesa de Cabeceira Pequena HARBOR,1146,52,30,-,ok,ok,ok,ok,19-nov.',
  '0819235 - Mesa de Cabeceira Pequena HARBOR,,38,22,-,ok,ok,#VALUE!,#VALUE!,19-nov.',
  'COMODA 6 B,1194,,300,,ok,17 e 18,18-nov.,19-nov.,24-nov.',
  ',,987,"51,92",,,,,,',
  'colocar caixa b,,,,,,,,,',
  'DEZEMBRO - LINHA DOS MONTADOS,,,,,,,,,',
  'Produto,Lote,M2,QTD,Emb.,OTM,Pre Corte,Usi,lix,EBM Real',
  '9327224 - Mesa de Cabeceira 2 Gavetas Logan MI,1206,152,70,-,24-nov.,26-nov.,30-nov.,2-dez.,4-dez.',
  '9322226 - Mesa de Cabeceira Carbon MI,1251,64,30,,30-nov.,2-dez.,4-dez.,9-dez.,11-dez.',
].join('\n');

/** Segunda linha (camas/cômodas): Mont/Pint e colunas "Mont." de índice depois. */
const CAMAS = [
  ',PRODUTO,Lote,M2 (T),Planej.,Real.,OTM,Pre Corte,Usi,lix,Mont,Pint,EMB Real,Mont.,Pint.,Obs.',
  '1ª SEMANA,CAMA KING (BARRAS),1023,7,300,296,ok,ok,ok,ok,ok,ok,3-nov.,"0,006",,PINTAR E EMBALAR',
  ',MESA VALERIE BIPARTIDA (Excluido),1138 / 1139,-,0,0,,,,,,,,,,',
  ',MESA VALERIE BIPARTIDA,1125/1126,101,40,0,ok,ok,ok,17-nov.,19-nov.,23-nov.,24-nov.,"0,119",,',
  ',CAMA QUEEN (BARRAS),1133,331,230,0,laminar,ok,26-nov.,27-nov.,30-nov.,1-dez.,2-dez.,,,',
  ',ESCRIVANINHA,1217,338,180,0,ok,ok,30-nov.,1-dez.,,,2 e 3,"0,521",,',
].join('\n');

describe('parseLotSchedule', () => {
  it('lê a linha dos montados com lote mesclado, "17 e 18" e #VALUE!', () => {
    const result = parseLotSchedule(MONTADOS, '2026-11-28');

    expect(result.detected_line).toBe('Linha dos montados');
    expect(
      result.rows.map((row) => [row.source_line, row.lots, row.quantity]),
    ).toEqual([
      [3, ['1140'], 170],
      [4, ['1145'], 25],
      [5, ['1145'], 8],
      [6, ['1146'], 30],
      [7, ['1146'], 22],
      [8, ['1194'], 300],
      [13, ['1206'], 70],
      [14, ['1251'], 30],
    ]);

    const [done, , , , unknownUsi, comoda, , december] = result.rows;

    expect(done.sectors.usinagem).toEqual({
      status: 'DONE',
      date: null,
      raw: 'ok',
    });
    expect(unknownUsi.sectors.usinagem).toEqual({
      status: 'UNKNOWN',
      date: null,
      raw: '#VALUE!',
    });
    expect(comoda.sectors.pre_corte).toEqual({
      status: 'DATE',
      date: '2026-11-18',
      raw: '17 e 18',
    });
    expect(comoda.sectors.usinagem?.date).toBe('2026-11-18');
    expect(comoda.sectors.embalagem?.date).toBe('2026-11-24');
    expect(december.sectors.usinagem?.date).toBe('2026-12-04');
    expect(result.warnings).toEqual([
      {
        line: 7,
        message:
          'Lote 1146: "#VALUE!" na coluna Usi não é uma data; o lote ficou sem prazo de usinagem.',
      },
    ]);
  });

  it('lê a linha das camas: lote duplo, excluídos ignorados e dia sem mês', () => {
    const result = parseLotSchedule(CAMAS, '2026-11-28');

    expect(result.detected_line).toBeNull();
    expect(result.rows.map((row) => row.lots)).toEqual([
      ['1023'],
      ['1125', '1126'],
      ['1133'],
      ['1217'],
    ]);

    const [king, valerie, queen, escrivaninha] = result.rows;

    expect(king.quantity).toBe(300);
    expect(king.sectors.montagem?.status).toBe('DONE');
    expect(valerie.sectors.usinagem).toEqual({
      status: 'DONE',
      date: null,
      raw: 'ok',
    });
    expect(valerie.sectors.montagem?.date).toBe('2026-11-19');
    expect(queen.sectors.otm).toEqual({
      status: 'UNKNOWN',
      date: null,
      raw: 'laminar',
    });
    expect(queen.sectors.usinagem?.date).toBe('2026-11-26');
    // "2 e 3" na embalagem, depois de 1-dez. na lixação: vale o último dia (03/12).
    expect(escrivaninha.sectors.embalagem?.date).toBe('2026-12-03');
  });

  it('usa o ano mais perto da referência na virada do ano', () => {
    const csv = [
      'Produto,Lote,Usi',
      'CAMA,1300,5-jan.',
      'CAMA,1301,20/12',
    ].join('\n');
    const result = parseLotSchedule(csv, '2026-12-15');

    expect(result.rows.map((row) => row.sectors.usinagem?.date)).toEqual([
      '2027-01-05',
      '2026-12-20',
    ]);
  });

  it('ignora com aviso a linha com lote curto, sem travar a planilha (ex.: .xlsx com ";" e datas ISO)', () => {
    const csv = [
      'Produto;Lote;QTD;Usi;EBM Real',
      'CRIADO MUDO LOGAN;1116;;ok;2025-11-20',
      'CRIADO MUDO LOGAN;1;;ok;2025-11-20',
      'Rustic Grey;;50;ok;2025-11-20',
      'TAMPO BANCO CASCAIS;177;;2025-01-21;2025-01-30',
    ].join('\n');
    const result = parseLotSchedule(csv, '2026-11-28');

    expect(result.rows.map((row) => row.lots)).toEqual([['1116'], ['177']]);
    expect(result.rows[1].sectors.usinagem?.date).toBe('2025-01-21');
    expect(result.warnings.map((warning) => warning.line)).toEqual([3, 4]);
    expect(result.warnings[0].message).toBe(
      '"CRIADO MUDO LOGAN": lote "1" inválido (precisa ter de 3 a 8 dígitos); a linha foi ignorada.',
    );
  });

  it('não transforma as cores abaixo do produto em linhas do lote', () => {
    const csv = [
      ';PRODUTO;Lote;QTD;OTM;Usi;EMB Real',
      ';CAMA KING;1247;150;2026-12-10;2026-12-16;22 e 23',
      ';FARMHOUSE BLACK;;;2026-12-09;2026-12-15;21/12',
      ';Rustic Walnut;;50;;;',
      ';DRIFTWOOD;;50;2026-12-09;2026-12-15;21/12',
      ';CAMA KING  (BARRAS);1248;150;2026-12-11;2026-12-17;23/12',
      ';8193227 - Mesa de Cabeceira Westbrook;;8;ok;2026-12-18;',
    ].join('\n');
    const result = parseLotSchedule(csv, '2026-11-28');

    expect(
      result.rows.map((row) => [row.lots, row.product, row.quantity]),
    ).toEqual([
      [['1247'], 'CAMA KING', 150],
      [['1248'], 'CAMA KING  (BARRAS)', 150],
      [['1248'], '8193227 - Mesa de Cabeceira Westbrook', 8],
    ]);
    expect(result.rows[0].sectors.usinagem?.date).toBe('2026-12-16');
    expect(result.warnings).toEqual([]);
  });

  it('descarta cor com o número do lote, lote "721 e 743" e cores de produto excluído', () => {
    const csv = [
      ';PRODUTO;Lote;QTD;Usi',
      ';CRIADO MUDO;721 e 743;400;ok',
      ';Farmhouse Black;;100;#NUM!',
      ';Rustic Walnut;743;200;#NUM!',
      ';Rustic White;;80;#NUM!',
      ';CAMA QUEEN (EXCLUIDO);1113;0;',
      ';FARMHOUSE BLACK;;70;#NUM!',
      ';ESCRIVANINHA;1137;80;ok',
      ';RUSTIC GREY;;;2026-11-16',
    ].join('\n');
    const result = parseLotSchedule(csv, '2026-11-28');

    expect(result.rows.map((row) => [row.lots, row.product])).toEqual([
      [['721', '743'], 'CRIADO MUDO'],
      [['1137'], 'ESCRIVANINHA'],
    ]);
    expect(result.rows[1].sectors.usinagem?.status).toBe('DONE');
    expect(result.warnings).toEqual([]);
  });
});
