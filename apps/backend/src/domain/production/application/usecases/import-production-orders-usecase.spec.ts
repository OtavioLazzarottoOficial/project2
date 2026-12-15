import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeMachine } from '../../../../../test/factories/make-machine.ts';
import { makeProductionOrder } from '../../../../../test/factories/make-production-order.ts';
import { ImportedFilesRepositoryInMemory } from '../../../../../test/repository-in-memory/imported-files-repository-in-memory.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import { parseCsv } from '../../../../infra/csv/parse-csv.ts';
import { buildSequencingMap } from '../../enterprise/services/build-sequencing-map.ts';
import { ImportValidationError } from '../errors/import-validation-error.ts';
import { ImportProductionOrdersUseCase } from './import-production-orders-usecase.ts';

const exampleCsv = readFileSync(
  new URL('../../../../../../../docs/exemplo-importacao.csv', import.meta.url),
  'utf8',
);

const HEADER =
  'maquina;produto;programacao;lote;op;componente;dimensoes;bitola;data_entrega;nec;rea;atv_anterior;pc_ciclo;t_setup;t_peca';

function csvRow(overrides: Partial<Record<string, string>> = {}) {
  const values = {
    maquina: 'PO CNC Bacci Jet 798',
    produto: '8190 - Espelho',
    programacao: '01/11/2026',
    lote: '1144',
    op: '42045571',
    componente: '734224 - Montante',
    dimensoes: '1880 x 60 x 29 mm',
    bitola: 'Ripa de 73x32mm (31,5x68)',
    data_entrega: '12/11/2026',
    nec: '56',
    rea: '0',
    atv_anterior: '56',
    pc_ciclo: '1',
    t_setup: '00:10:00',
    t_peca: '00:01:00',
    ...overrides,
  };

  return HEADER.split(';')
    .map((column) => values[column as keyof typeof values])
    .join(';');
}

describe('Importar OPs (RF-004)', () => {
  let machines: MachinesRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;
  let files: ImportedFilesRepositoryInMemory;
  let sut: ImportProductionOrdersUseCase;

  beforeEach(() => {
    machines = new MachinesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    files = new ImportedFilesRepositoryInMemory();
    sut = new ImportProductionOrdersUseCase(machines, orders, files);
  });

  it('CA-002/CA-008: importa as 31 OPs do PDF e reproduz os totais do mapa', async () => {
    const result = await sut.execute({ rows: parseCsv(exampleCsv) });

    expect(result.isRight()).toBe(true);
    expect(result.value).toMatchObject({
      created: 31,
      updated: 0,
      machines_created: ['PO CNC Bacci Jet 798'],
    });
    expect(machines.items).toHaveLength(1);
    expect(orders.items).toHaveLength(31);
    expect(orders.items.map((order) => order.sequence)).toEqual(
      Array.from({ length: 31 }, (_, index) => index + 1),
    );

    const map = buildSequencingMap(orders.items, '2026-11-19');

    expect(map.totals.required_qty).toBe(4054);
    expect(map.totals.production_seconds).toBe(86400 + 5 * 3600 + 19 * 60 + 20);
    expect(map.totals.setup_seconds).toBe(3 * 3600 + 28 * 60 + 41);
    // 00:12:34 no PDF só fecha com 19,5 s reais nos pés traseiros (exibidos como 00:00:19).
    expect(map.totals.piece_seconds).toBe(12 * 60 + 34);
    expect(map.totals.area_m2).toBeCloseTo(216.12, 1);

    expect(
      map.by_date.map((d) => [
        d.due_date,
        d.required_qty,
        d.production_seconds,
        d.late,
      ]),
    ).toEqual([
      ['2026-11-12', 56, 56 * 60, true],
      ['2026-11-13', 208, 34 * 60 + 40, true],
      ['2026-11-16', 160, 3600, true],
      ['2026-11-19', 400, 3 * 3600 + 40 * 60, false],
      ['2026-11-23', 400, 3 * 3600 + 20 * 60, false],
      ['2026-11-24', 800, 5 * 3600 + 46 * 60 + 40, false],
      ['2026-11-25', 1300, 7 * 3600 + 7 * 60, false],
      ['2026-11-26', 330, 2 * 3600 + 55 * 60, false],
      ['2026-11-27', 400, 4 * 3600, false],
    ]);

    const lot1214 = map.by_lot.find((lot) => lot.lot === '1214');

    expect(lot1214).toMatchObject({
      required_qty: 1600,
      production_seconds: 9 * 3600 + 13 * 60 + 20,
    });
    expect(map.by_lot.filter((lot) => lot.late).map((lot) => lot.lot)).toEqual([
      '1129',
      '1144',
      '1146',
      '1147',
    ]);

    const sawmill = Object.fromEntries(
      map.sawmill.map((s) => [s.gauge, s.required_m3]),
    );

    expect(sawmill['Ripa de 73x32mm (31,5x68)']).toBeCloseTo(0.18, 2);
    expect(sawmill['Ripa de 73x22 mm (68x21,5)']).toBeCloseTo(0.3, 2);
    expect(sawmill['Ripa de 50x22mm (47x21,5)']).toBeCloseTo(0.02, 2);
  });

  it('CA-003: rejeita o arquivo inteiro quando uma linha tem Rea > Nec', async () => {
    const csv = [
      HEADER,
      csvRow(),
      csvRow({ op: '2', nec: '10', rea: '11' }),
    ].join('\n');

    const result = await sut.execute({ rows: parseCsv(csv) });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(ImportValidationError);

    const error = result.value as ImportValidationError;

    expect(error.errors).toEqual([
      expect.objectContaining({ line: 3, field: 'produced_qty' }),
    ]);
    expect(orders.items).toHaveLength(0);
    expect(machines.items).toHaveLength(0);
  });

  it('aponta cada campo inválido com a linha do arquivo', async () => {
    const csv = [
      HEADER,
      csvRow({
        data_entrega: '31/02/2026',
        t_peca: '1 min',
        dimensoes: 'grande',
      }),
      csvRow(),
      csvRow(),
    ].join('\n');

    const result = await sut.execute({ rows: parseCsv(csv) });
    const error = result.value as ImportValidationError;

    expect(error.errors.map((e) => [e.line, e.field])).toEqual([
      [2, 'data_entrega'],
      [2, 'dimensoes'],
      [2, 't_peca'],
      [4, 'op'],
    ]);
  });

  it('rejeita cabeçalho sem colunas obrigatórias', async () => {
    const result = await sut.execute({ rows: parseCsv('op;nec\n1;2') });
    const error = result.value as ImportValidationError;

    expect(error.errors[0]).toMatchObject({ line: 1, field: 'cabeçalho' });
  });

  it('reimportação atualiza a OP existente e mantém a posição na fila', async () => {
    const machine = makeMachine({ name: 'PO CNC Bacci Jet 798' });
    const existing = makeProductionOrder({
      number: '42045571',
      machine_id: machine.id,
      required_qty: 56,
      sequence: 3,
    });

    machines.items.push(machine);
    orders.items.push(existing);

    const csv = [
      HEADER,
      csvRow({ nec: '80', data_entrega: '20/11/2026' }),
      csvRow({ op: '999' }),
    ].join('\n');
    const result = await sut.execute({ rows: parseCsv(csv) });

    expect(result.value).toMatchObject({
      created: 1,
      updated: 1,
      machines_created: [],
    });
    expect(existing.required_qty).toBe(80);
    expect(existing.due_date).toBe('2026-11-20');
    expect(existing.sequence).toBe(3);
    expect(orders.items.find((o) => o.number === '999')?.sequence).toBe(4);
  });

  it('mesma OP em datas diferentes na máquina vira passagens (OP e OP-2)', async () => {
    // Como no mapa da Furadeira F400: a 2ª operação vem antes no arquivo.
    const csv = [
      HEADER,
      csvRow({ op: '42048360', data_entrega: '03/12/2026', atv_anterior: '0' }),
      csvRow({ op: '42048360', data_entrega: '30/11/2026', atv_anterior: '0' }),
    ].join('\n');

    const first = await sut.execute({ rows: parseCsv(csv) });

    expect(first.value).toMatchObject({ created: 2, updated: 0 });
    expect(orders.items.map((o) => [o.number, o.due_date])).toEqual([
      ['42048360-2', '2026-12-03'],
      ['42048360', '2026-11-30'],
    ]);

    // Reimportar o mesmo arquivo atualiza as duas passagens.
    const again = await sut.execute({ rows: parseCsv(csv) });

    expect(again.value).toMatchObject({ created: 0, updated: 2 });
    expect(orders.items).toHaveLength(2);
  });

  it('quando a 1ª passagem concluída sai do relatório, a linha vai para a 2ª', async () => {
    const machine = makeMachine({ name: 'PO CNC Bacci Jet 798' });
    const done = makeProductionOrder({
      number: '42048360',
      machine_id: machine.id,
      required_qty: 56,
      produced_qty: 56,
    });
    const second = makeProductionOrder({
      number: '42048360-2',
      machine_id: machine.id,
      required_qty: 56,
      produced_qty: 0,
    });

    machines.items.push(machine);
    orders.items.push(done, second);

    const csv = [
      HEADER,
      csvRow({ op: '42048360', data_entrega: '04/12/2026' }),
    ].join('\n');
    const result = await sut.execute({ rows: parseCsv(csv) });

    expect(result.value).toMatchObject({ created: 0, updated: 1 });
    expect(second.due_date).toBe('2026-12-04');
    expect(done.produced_qty).toBe(56);
  });

  it('a mesma OP em outra máquina no mesmo envio continua sendo erro', async () => {
    const csv = [
      HEADER,
      csvRow({ op: '42048360' }),
      csvRow({ op: '42048360', maquina: 'PO Furadeira Automatica F400-as' }),
    ].join('\n');
    const result = await sut.execute({ rows: parseCsv(csv) });

    expect(result.value).toBeInstanceOf(ImportValidationError);
    expect((result.value as ImportValidationError).errors).toEqual([
      expect.objectContaining({
        line: 3,
        field: 'op',
        message: 'A OP 42048360 já aparece na linha 2.',
      }),
    ]);
  });
});
