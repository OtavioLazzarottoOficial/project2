import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import {
  ImportedFile,
  type ImportedFileKind,
} from '../../enterprise/imported-file.ts';
import { Machine } from '../../enterprise/machine.ts';
import { parseBrazilianDate } from '../../enterprise/object-values/calendar-date.ts';
import { parseClockDuration } from '../../enterprise/object-values/clock-duration.ts';
import { DimensionsObjectValue } from '../../enterprise/object-values/dimensions-object-value.ts';
import {
  ProductionOrder,
  type ProductionOrderPlanning,
} from '../../enterprise/production-order.ts';
import {
  ImportValidationError,
  type ImportRowError,
} from '../errors/import-validation-error.ts';
import { ImportedFilesRepository } from '../repositories/imported-files-repository.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';

/**
 * OP lida do arquivo, com colunas já normalizadas (ver docs/csv-layout.md).
 * Vem do CSV ou do Mapa de Sequenciamento em PDF.
 */
export interface ImportRow {
  /** Linha do arquivo (1 = cabeçalho), usada nas mensagens de erro. */
  line: number;
  /** Onde está a OP, para as mensagens de erro (ex.: "mapa.pdf, pág. 2, OP 123"). */
  source?: string;
  /** Índice do arquivo em `files` de onde veio a linha (padrão 0). */
  file_index?: number;
  values: Record<string, string | undefined>;
}

export interface ImportFileSpec {
  name: string;
  kind: ImportedFileKind;
}

export interface ImportProductionOrdersUseCaseRequest {
  rows: ImportRow[];
  /** Arquivos enviados; cada OP fica vinculada ao seu (para exclusão). */
  files?: ImportFileSpec[];
}

export type ImportProductionOrdersUseCaseResponse = Either<
  ImportValidationError,
  {
    created: number;
    updated: number;
    machines_created: string[];
    imported_files: ImportedFile[];
    /** OPs gravadas (novas e atualizadas), para o cadastro de produtos. */
    orders: ProductionOrder[];
  }
>;

interface ParsedRow {
  line: number;
  /** Número gravado: o da OP, ou "OP-2", "OP-3"… nas passagens seguintes. */
  number: string;
  /** false quando o arquivo não tem a coluna bitola (PDF): mantém a bitola atual. */
  has_gauge: boolean;
  machine_name: string;
  planning: Omit<ProductionOrderPlanning, 'machine_id'>;
  produced_qty: number;
}

/** Passagens procuradas no banco para cada OP (OP, OP-2 … OP-9). */
const MAX_OPERATIONS = 9;

/** 1 → "42048360"; 2 → "42048360-2". */
function operationNumber(number: string, operation: number) {
  return operation === 1 ? number : `${number}-${operation}`;
}

function operationOf(number: string, stored: string) {
  return stored === number ? 1 : Number(stored.slice(number.length + 1));
}

/**
 * Liga cada aparição da OP no arquivo (já na ordem da entrega) a uma passagem
 * gravada, pela ordem das passagens. Se o arquivo traz menos passagens do que
 * as gravadas, as primeiras já concluídas saíram do relatório e são puladas.
 * Aparições a mais viram passagens novas com o próximo número livre.
 */
function assignOperationNumbers(
  number: string,
  rows: ParsedRow[],
  existing: ProductionOrder[],
) {
  const stored = existing
    .filter(
      (order) =>
        order.number === number ||
        (order.number.startsWith(`${number}-`) &&
          /^\d+$/.test(order.number.slice(number.length + 1))),
    )
    .sort(
      (a, b) => operationOf(number, a.number) - operationOf(number, b.number),
    );
  const candidates = [...stored];

  while (candidates.length > rows.length && candidates[0]?.is_completed) {
    candidates.shift();
  }

  let next =
    stored.reduce(
      (max, order) => Math.max(max, operationOf(number, order.number)),
      0,
    ) + 1;

  rows.forEach((row, index) => {
    const match = candidates[index];

    row.number = match ? match.number : operationNumber(number, next++);
  });
}

const REQUIRED_COLUMNS = [
  'maquina',
  'produto',
  'programacao',
  'lote',
  'op',
  'componente',
  'dimensoes',
  'data_entrega',
  'nec',
  't_setup',
  't_peca',
] as const;

/** Número no formato brasileiro: "1.300", "1.300,00", "56,00", "6,32". */
function parseDecimal(text: string) {
  const parsed = Number(text.replace(/\./g, '').replace(',', '.'));

  return Number.isFinite(parsed) ? parsed : null;
}

function parseInteger(value: string | undefined, fallback?: number) {
  const text = (value ?? '').trim();

  if (!text) {
    return fallback ?? null;
  }

  const parsed = parseDecimal(text);

  return parsed !== null && Number.isInteger(parsed) ? parsed : null;
}

@Injectable()
export class ImportProductionOrdersUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
    private readonly importedFilesRepository: ImportedFilesRepository,
  ) {}

  async execute(
    request: ImportProductionOrdersUseCaseRequest,
  ): Promise<ImportProductionOrdersUseCaseResponse> {
    const errors: ImportRowError[] = [];

    if (request.rows.length === 0) {
      return left(
        new ImportValidationError([
          { line: 1, field: 'arquivo', message: 'O arquivo não contém OPs.' },
        ]),
      );
    }

    const missingColumns = REQUIRED_COLUMNS.filter(
      (column) => !(column in request.rows[0].values),
    );

    if (missingColumns.length > 0) {
      return left(
        new ImportValidationError([
          {
            line: 1,
            field: 'cabeçalho',
            message: `Colunas obrigatórias ausentes: ${missingColumns.join(', ')}.`,
          },
        ]),
      );
    }

    const parsedRows: ParsedRow[] = [];
    const rowsByNumber = new Map<string, ParsedRow[]>();
    const machineKey = (row: ParsedRow) =>
      Machine.normalizeName(row.machine_name).toLowerCase();
    const sourceByLine = new Map(
      request.rows.map((row) => [row.line, row.source]),
    );
    const withSource = (list: ImportRowError[]) =>
      list.map((error) => {
        const source = sourceByLine.get(error.line);

        return source && !error.source ? { ...error, source } : error;
      });

    request.rows.forEach(({ line, values }) => {
      const parsed = this.parseRow(values, line, errors);

      if (!parsed) {
        return;
      }

      const group = rowsByNumber.get(parsed.number) ?? [];
      // Continua sendo erro a mesma OP em outra máquina no mesmo envio, ou
      // repetida com a mesma data de entrega (linha duplicada).
      const conflict = group.find(
        (row) =>
          machineKey(row) !== machineKey(parsed) ||
          row.planning.due_date === parsed.planning.due_date,
      );

      if (conflict) {
        const where = sourceByLine.get(conflict.line);

        errors.push({
          line,
          field: 'op',
          message: where
            ? `A OP ${parsed.number} já aparece em ${where}.`
            : `A OP ${parsed.number} já aparece na linha ${conflict.line}.`,
        });

        return;
      }

      group.push(parsed);
      rowsByNumber.set(parsed.number, group);
      parsedRows.push(parsed);
    });

    // A mesma OP mais de uma vez na máquina (datas diferentes) são operações
    // do roteiro: cada uma vira uma passagem, na ordem da data de entrega.
    for (const group of rowsByNumber.values()) {
      group.sort(
        (a, b) =>
          a.planning.due_date.localeCompare(b.planning.due_date) ||
          a.line - b.line,
      );
    }

    if (errors.length > 0) {
      return left(new ImportValidationError(withSource(errors)));
    }

    const machinesByName = new Map<string, Machine>();
    const newMachines: Machine[] = [];

    for (const machine of await this.machinesRepository.findMany()) {
      machinesByName.set(machine.name.toLowerCase(), machine);
    }

    for (const row of parsedRows) {
      const key = Machine.normalizeName(row.machine_name).toLowerCase();

      if (machinesByName.has(key)) {
        continue;
      }

      const machineResult = Machine.create({ name: row.machine_name });

      if (machineResult.isLeft()) {
        errors.push({
          line: row.line,
          field: 'maquina',
          message: machineResult.value.message,
        });

        continue;
      }

      machinesByName.set(key, machineResult.value);
      newMachines.push(machineResult.value);
    }

    // Um registro por arquivo enviado, com as máquinas encontradas nele.
    const fileIndexByLine = new Map(
      request.rows.map((row) => [row.line, row.file_index ?? 0]),
    );
    const specs: ImportFileSpec[] = request.files?.length
      ? request.files
      : [{ name: 'Importação CSV', kind: 'CSV' }];
    const fileOf = (row: ParsedRow) =>
      Math.min(fileIndexByLine.get(row.line) ?? 0, specs.length - 1);
    const importedFiles = specs.map((spec, index) =>
      ImportedFile.create({
        name: spec.name,
        kind: spec.kind,
        machines: parsedRows
          .filter((row) => fileOf(row) === index)
          .map(
            (row) =>
              machinesByName.get(
                Machine.normalizeName(row.machine_name).toLowerCase(),
              )?.name ?? Machine.normalizeName(row.machine_name),
          ),
      }),
    );
    const usedFiles = new Set<number>();

    const existing = await this.productionOrdersRepository.findManyByNumbers(
      [...rowsByNumber.keys()].flatMap((number) =>
        Array.from({ length: MAX_OPERATIONS }, (_, index) =>
          operationNumber(number, index + 1),
        ),
      ),
    );

    for (const [number, group] of rowsByNumber) {
      assignOperationNumbers(number, group, existing);
    }

    const existingByNumber = new Map(
      existing.map((order) => [order.number, order]),
    );
    const toSave: ProductionOrder[] = [];
    let created = 0;
    let updated = 0;

    for (const row of parsedRows) {
      const machine = machinesByName.get(
        Machine.normalizeName(row.machine_name).toLowerCase(),
      );

      if (!machine) {
        continue;
      }

      const planning = { ...row.planning, machine_id: machine.id };
      const current = existingByNumber.get(row.number);

      if (current) {
        const result = current.updatePlanning(
          row.has_gauge ? planning : { ...planning, gauge: current.gauge },
          row.produced_qty,
        );

        if (result.isLeft()) {
          errors.push({
            line: row.line,
            field: result.value.field,
            message: result.value.message,
          });

          continue;
        }

        current.attachToImportedFile(importedFiles[fileOf(row)].id);
        usedFiles.add(fileOf(row));
        toSave.push(current);
        updated++;

        continue;
      }

      const orderResult = ProductionOrder.create({
        ...planning,
        number: row.number,
        produced_qty: row.produced_qty,
        imported_file_id: importedFiles[fileOf(row)].id,
      });

      if (orderResult.isLeft()) {
        errors.push({
          line: row.line,
          field: orderResult.value.field,
          message: orderResult.value.message,
        });

        continue;
      }

      usedFiles.add(fileOf(row));
      toSave.push(orderResult.value);
      created++;
    }

    if (errors.length > 0) {
      return left(new ImportValidationError(withSource(errors)));
    }

    await this.placeNewOrdersAtQueueEnd(toSave);

    for (const machine of newMachines) {
      await this.machinesRepository.create(machine);
    }

    const savedFiles = importedFiles.filter((_, index) => usedFiles.has(index));

    await this.importedFilesRepository.createMany(savedFiles);
    await this.productionOrdersRepository.saveMany(toSave);

    return right({
      created,
      updated,
      machines_created: newMachines.map((machine) => machine.name),
      imported_files: savedFiles,
      orders: toSave,
    });
  }

  /** RN-005: OP sem posição entra no fim da fila da sua máquina. */
  private async placeNewOrdersAtQueueEnd(orders: ProductionOrder[]) {
    const unplaced = orders.filter(
      (order) => order.sequence === 0 && !order.is_completed,
    );
    const lastByMachine = new Map<string, number>();

    for (const order of unplaced) {
      const machineId = order.machine_id.toString();

      if (!lastByMachine.has(machineId)) {
        const pending =
          await this.productionOrdersRepository.findPendingByMachine(machineId);
        const last = pending.reduce(
          (max, item) => Math.max(max, item.sequence),
          0,
        );

        lastByMachine.set(machineId, last);
      }

      const next = (lastByMachine.get(machineId) ?? 0) + 1;

      order.placeAt(next);
      lastByMachine.set(machineId, next);
    }
  }

  private parseRow(
    row: ImportRow['values'],
    line: number,
    errors: ImportRowError[],
  ): ParsedRow | null {
    const startErrors = errors.length;
    const fail = (field: string, message: string) =>
      errors.push({ line, field, message });
    const text = (column: string) => (row[column] ?? '').trim();

    const required = (column: string, label: string) => {
      const value = text(column);

      if (!value) {
        fail(column, `${label} é obrigatório(a).`);
      }

      return value;
    };

    const machine_name = required('maquina', 'A máquina');
    const product = required('produto', 'O produto');
    const lot = required('lote', 'O lote');
    const number = required('op', 'O número da OP');
    const component = required('componente', 'O componente');

    const schedule_date = parseBrazilianDate(text('programacao'));

    if (!schedule_date) {
      fail('programacao', 'Data de programação inválida (use dd/mm/aaaa).');
    }

    const due_date = parseBrazilianDate(text('data_entrega'));

    if (!due_date) {
      fail('data_entrega', 'Data de entrega inválida (use dd/mm/aaaa).');
    }

    const dimensions = DimensionsObjectValue.parse(text('dimensoes'));

    if (dimensions.isLeft()) {
      fail('dimensoes', dimensions.value.message);
    }

    const required_qty = parseInteger(row.nec);
    const produced_qty = parseInteger(row.rea, 0);
    const previous_activity_qty = parseInteger(row.atv_anterior, 0);
    const pieces_per_cycle = parseInteger(row.pc_ciclo, 1);

    if (required_qty === null) {
      fail('nec', 'Quantidade necessária inválida.');
    }

    if (produced_qty === null) {
      fail('rea', 'Quantidade realizada inválida.');
    }

    if (previous_activity_qty === null) {
      fail('atv_anterior', 'Atividade anterior inválida.');
    }

    if (pieces_per_cycle === null) {
      fail('pc_ciclo', 'Peças por ciclo inválido.');
    }

    const setup_seconds = parseClockDuration(text('t_setup'));
    const piece_seconds = parseClockDuration(text('t_peca'));

    if (setup_seconds === null) {
      fail('t_setup', 'Tempo de setup inválido (use HH:MM:SS).');
    }

    if (piece_seconds === null) {
      fail('t_peca', 'Tempo por peça inválido (use HH:MM:SS).');
    }

    const areaText = text('m2');
    const informed_area_m2 = areaText ? parseDecimal(areaText) : null;

    if (areaText && (informed_area_m2 === null || informed_area_m2 < 0)) {
      fail('m2', 'm² inválido.');
    }

    if (errors.length > startErrors || dimensions.isLeft()) {
      return null;
    }

    return {
      line,
      number,
      has_gauge: 'bitola' in row,
      machine_name,
      produced_qty: produced_qty as number,
      planning: {
        product,
        schedule_date: schedule_date as string,
        lot,
        component,
        dimensions: dimensions.value,
        informed_area_m2,
        gauge: text('bitola') || null,
        due_date: due_date as string,
        required_qty: required_qty as number,
        previous_activity_qty: previous_activity_qty as number,
        pieces_per_cycle: pieces_per_cycle as number,
        setup_seconds: setup_seconds as number,
        piece_seconds: piece_seconds as number,
      },
    };
  }
}
