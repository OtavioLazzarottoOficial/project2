import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import {
  LotSchedule,
  type SectorTargets,
} from '../../enterprise/lot-schedule.ts';
import {
  ImportValidationError,
  type ImportRowError,
} from '../errors/import-validation-error.ts';
import { LotSchedulesRepository } from '../repositories/lot-schedules-repository.ts';

/** Linha da planilha já interpretada (um ou mais lotes com os mesmos prazos). */
export interface LotScheduleRow {
  source_line: number;
  lots: string[];
  product: string;
  quantity: number | null;
  sectors: SectorTargets;
}

export interface ImportLotSchedulesUseCaseRequest {
  line: string;
  rows: LotScheduleRow[];
}

export type ImportLotSchedulesUseCaseResponse = Either<
  ImportValidationError,
  { line: string; lots: number; rows: number }
>;

/** Número de lote aceito (3 a 8 dígitos). */
export const LOT_PATTERN = /^\d{3,8}$/;

/**
 * Importa a planilha de prazos por setor de uma linha de produção,
 * substituindo os lotes que a linha tinha (RN-003: tudo ou nada).
 */
@Injectable()
export class ImportLotSchedulesUseCase {
  constructor(
    private readonly lotSchedulesRepository: LotSchedulesRepository,
  ) {}

  async execute({
    line,
    rows,
  }: ImportLotSchedulesUseCaseRequest): Promise<ImportLotSchedulesUseCaseResponse> {
    const errors: ImportRowError[] = [];
    const lineName = line.trim();

    if (!lineName) {
      errors.push({
        line: 0,
        field: 'linha',
        message: 'Informe a linha de produção da planilha.',
      });
    }

    if (rows.length === 0) {
      errors.push({
        line: 0,
        field: 'arquivo',
        message:
          'Nenhum lote encontrado. A planilha precisa de um cabeçalho com as colunas "Lote" e "Usi".',
      });
    }

    for (const row of rows) {
      for (const lot of row.lots) {
        if (!LOT_PATTERN.test(lot)) {
          errors.push({
            line: row.source_line,
            field: 'lote',
            message: `Lote "${lot}" inválido.`,
          });
        }
      }
    }

    if (errors.length > 0) {
      return left(new ImportValidationError(errors));
    }

    const importedAt = new Date();
    const schedules = rows.flatMap((row) =>
      row.lots.map((lot) =>
        LotSchedule.create({
          line: lineName,
          lot,
          product: row.product,
          quantity: row.quantity,
          sectors: row.sectors,
          source_line: row.source_line,
          imported_at: importedAt,
        }),
      ),
    );

    await this.lotSchedulesRepository.replaceLine(lineName, schedules);

    return right({
      line: lineName,
      lots: new Set(schedules.map((schedule) => schedule.lot)).size,
      rows: rows.length,
    });
  }
}
