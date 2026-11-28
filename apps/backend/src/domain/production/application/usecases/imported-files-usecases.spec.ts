import { beforeEach, describe, expect, it } from 'vitest';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import { ImportedFilesRepositoryInMemory } from '../../../../../test/repository-in-memory/imported-files-repository-in-memory.ts';
import { MachinesRepositoryInMemory } from '../../../../../test/repository-in-memory/machines-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from '../../../../../test/repository-in-memory/production-orders-repository-in-memory.ts';
import { ImportedFileNotFoundError } from '../errors/imported-file-not-found-error.ts';
import { DeleteImportedFileUseCase } from './delete-imported-file-usecase.ts';
import {
  ImportProductionOrdersUseCase,
  type ImportRow,
} from './import-production-orders-usecase.ts';
import { ListImportedFilesUseCase } from './list-imported-files-usecase.ts';

let line = 1;

function row(op: string, maquina: string, file_index: number): ImportRow {
  line++;

  return {
    line,
    file_index,
    values: {
      maquina,
      produto: '8190 - Espelho',
      programacao: '01/11/2026',
      lote: '1144',
      op,
      componente: `${op} - Componente`,
      dimensoes: '1000 x 100 x 19 mm',
      data_entrega: '30/11/2026',
      nec: '10',
      rea: '0',
      atv_anterior: '10',
      pc_ciclo: '1',
      t_setup: '00:10:00',
      t_peca: '00:00:30',
    },
  };
}

describe('Arquivos importados', () => {
  let machines: MachinesRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;
  let files: ImportedFilesRepositoryInMemory;
  let importOrders: ImportProductionOrdersUseCase;
  let listFiles: ListImportedFilesUseCase;
  let deleteFile: DeleteImportedFileUseCase;

  beforeEach(() => {
    line = 1;
    machines = new MachinesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    files = new ImportedFilesRepositoryInMemory();
    importOrders = new ImportProductionOrdersUseCase(machines, orders, files);
    listFiles = new ListImportedFilesUseCase(files, orders);
    deleteFile = new DeleteImportedFileUseCase(files, orders);
  });

  async function importPdfs() {
    const result = await importOrders.execute({
      rows: [
        row('1', 'Jet 798', 0),
        row('2', 'Jet 798', 0),
        row('3', 'Artist', 1),
      ],
      files: [
        { name: 'Jet 798.pdf', kind: 'PDF' },
        { name: 'Artist.pdf', kind: 'PDF' },
      ],
    });

    expect(result.isRight()).toBe(true);
  }

  const fileId = (name: string) =>
    files.items.find((file) => file.name === name)?.id.toString() ?? '';

  it('registra um arquivo por PDF, com a máquina detectada, e vincula as OPs', async () => {
    await importPdfs();

    const result = await listFiles.execute();

    expect(result.isRight()).toBe(true);
    expect(
      result.value?.files.map((item) => ({
        name: item.file.name,
        kind: item.file.kind,
        machines: item.file.machines,
        orders: item.orders,
      })),
    ).toEqual(
      expect.arrayContaining([
        { name: 'Jet 798.pdf', kind: 'PDF', machines: ['Jet 798'], orders: 2 },
        { name: 'Artist.pdf', kind: 'PDF', machines: ['Artist'], orders: 1 },
      ]),
    );
  });

  it('excluir o arquivo apaga as OPs dele, os apontamentos e renumera a fila', async () => {
    await importPdfs();
    // Uma OP de outro arquivo na mesma máquina, depois das OPs do Jet 798.
    await importOrders.execute({
      rows: [row('4', 'Jet 798', 0)],
      files: [{ name: 'Jet 798 (2).pdf', kind: 'PDF' }],
    });

    const first = orders.items.find((order) => order.number === '1');

    first?.registerProduction(3, new UniqueEntityID());
    if (first) await orders.save(first);

    expect(orders.entries).toHaveLength(1);

    const result = await deleteFile.execute({ file_id: fileId('Jet 798.pdf') });

    expect(result.isRight()).toBe(true);
    expect(result.value).toEqual({ deleted_orders: 2 });
    expect(orders.items.map((order) => order.number).sort()).toEqual([
      '3',
      '4',
    ]);
    expect(orders.entries).toHaveLength(0);
    expect(files.items.map((file) => file.name).sort()).toEqual([
      'Artist.pdf',
      'Jet 798 (2).pdf',
    ]);
    // OP 4 estava na posição 3 da Jet 798; agora é a primeira.
    expect(orders.items.find((order) => order.number === '4')?.sequence).toBe(
      1,
    );
  });

  it('OP reimportada por outro PDF passa a pertencer ao arquivo mais novo', async () => {
    await importPdfs();
    await importOrders.execute({
      rows: [row('2', 'Jet 798', 0)],
      files: [{ name: 'Jet 798 atualizado.pdf', kind: 'PDF' }],
    });

    await deleteFile.execute({ file_id: fileId('Jet 798.pdf') });

    // Só a OP 1 era ainda do arquivo antigo; a 2 foi reimportada.
    expect(orders.items.map((order) => order.number).sort()).toEqual([
      '2',
      '3',
    ]);
  });

  it('arquivo inexistente', async () => {
    const result = await deleteFile.execute({
      file_id: new UniqueEntityID().toString(),
    });

    expect(result.value).toBeInstanceOf(ImportedFileNotFoundError);
  });
});
