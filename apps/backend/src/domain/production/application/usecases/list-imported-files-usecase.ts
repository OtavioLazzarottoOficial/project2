import { Injectable } from '@nestjs/common';
import { right, type Either } from '../../../../core/either.ts';
import type { ImportedFile } from '../../enterprise/imported-file.ts';
import { ImportedFilesRepository } from '../repositories/imported-files-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';

export interface ImportedFileSummary {
  file: ImportedFile;
  /** OPs que ainda pertencem ao arquivo (não foram reimportadas por outro). */
  orders: number;
  pending_orders: number;
  /** OPs com algum realizado (apontado ou vindo do ERP). */
  orders_with_production: number;
  produced_qty: number;
}

export type ListImportedFilesUseCaseResponse = Either<
  null,
  { files: ImportedFileSummary[] }
>;

/** Arquivos importados, mais recentes primeiro, com as OPs de cada um. */
@Injectable()
export class ListImportedFilesUseCase {
  constructor(
    private readonly importedFilesRepository: ImportedFilesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(): Promise<ListImportedFilesUseCaseResponse> {
    const files = await this.importedFilesRepository.findMany();
    const orders =
      await this.productionOrdersRepository.findManyByImportedFiles(
        files.map((file) => file.id.toString()),
      );

    return right({
      files: files.map((file) => {
        const own = orders.filter((order) =>
          order.imported_file_id?.equals(file.id),
        );

        return {
          file,
          orders: own.length,
          pending_orders: own.filter((order) => !order.is_completed).length,
          orders_with_production: own.filter((order) => order.produced_qty > 0)
            .length,
          produced_qty: own.reduce((sum, order) => sum + order.produced_qty, 0),
        };
      }),
    });
  }
}
