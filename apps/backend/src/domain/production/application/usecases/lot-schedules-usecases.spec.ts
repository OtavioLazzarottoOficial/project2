import { beforeEach, describe, expect, it } from 'vitest';
import { LotConfirmationsRepositoryInMemory } from '../../../../../test/repository-in-memory/lot-confirmations-repository-in-memory.ts';
import { LotSchedulesRepositoryInMemory } from '../../../../../test/repository-in-memory/lot-schedules-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import { ImportValidationError } from '../errors/import-validation-error.ts';
import {
  ImportLotSchedulesUseCase,
  type LotScheduleRow,
} from './import-lot-schedules-usecase.ts';
import { ListLotSchedulesUseCase } from './list-lot-schedules-usecase.ts';

function row(
  source_line: number,
  lots: string[],
  usinagem: string,
): LotScheduleRow {
  return {
    source_line,
    lots,
    product: `Produto ${lots.join('/')}`,
    quantity: 10,
    sectors: { usinagem: { status: 'DATE', date: usinagem, raw: usinagem } },
  };
}

describe('Planilha de lotes', () => {
  let repository: LotSchedulesRepositoryInMemory;
  let importSchedules: ImportLotSchedulesUseCase;
  let listSchedules: ListLotSchedulesUseCase;

  beforeEach(() => {
    repository = new LotSchedulesRepositoryInMemory();
    importSchedules = new ImportLotSchedulesUseCase(repository);
    listSchedules = new ListLotSchedulesUseCase(
      repository,
      new LotConfirmationsRepositoryInMemory(),
      new ProductionOrdersRepositoryInMemory(),
    );
  });

  it('importa a linha, um registro por lote (lote duplo vira dois)', async () => {
    const result = await importSchedules.execute({
      line: 'Linha dos montados',
      rows: [
        row(3, ['1140'], '2026-11-30'),
        row(4, ['1125', '1126'], '2026-12-02'),
      ],
    });

    expect(result.isRight() && result.value).toEqual({
      line: 'Linha dos montados',
      lots: 3,
      rows: 2,
    });

    const listed = await listSchedules.execute();

    expect(
      listed.isRight() &&
        listed.value.schedules.map((schedule) => [
          schedule.lot,
          schedule.sector('usinagem').date,
        ]),
    ).toEqual([
      ['1140', '2026-11-30'],
      ['1125', '2026-12-02'],
      ['1126', '2026-12-02'],
    ]);
  });

  it('reimportar substitui só os lotes da mesma linha', async () => {
    await importSchedules.execute({
      line: 'Linha A',
      rows: [row(3, ['1001'], '2026-11-30')],
    });
    await importSchedules.execute({
      line: 'Linha B',
      rows: [row(3, ['2001'], '2026-11-30')],
    });
    await importSchedules.execute({
      line: 'Linha A',
      rows: [row(3, ['1002'], '2026-12-01')],
    });

    expect(
      repository.items
        .map((item) => [item.line, item.lot])
        .sort((a, b) => a.join().localeCompare(b.join())),
    ).toEqual([
      ['Linha A', '1002'],
      ['Linha B', '2001'],
    ]);
  });

  it('rejeita sem linha ou sem lotes, sem apagar o que existia', async () => {
    await importSchedules.execute({
      line: 'Linha A',
      rows: [row(3, ['1001'], '2026-11-30')],
    });

    const result = await importSchedules.execute({ line: ' ', rows: [] });

    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(ImportValidationError);
    expect(
      (result.value as ImportValidationError).errors.map(
        (error) => error.field,
      ),
    ).toEqual(['linha', 'arquivo']);
    expect(repository.items).toHaveLength(1);
  });
});
