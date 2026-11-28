import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { ImportedFileNotFoundError } from '../errors/imported-file-not-found-error.ts';
import { ImportedFilesRepository } from '../repositories/imported-files-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';
import { sortByQueuePosition } from './sort-by-queue-position.ts';

export interface DeleteImportedFileUseCaseRequest {
  file_id: string;
}

export type DeleteImportedFileUseCaseResponse = Either<
  ImportedFileNotFoundError,
  { deleted_orders: number }
>;

/**
 * Exclui um arquivo importado e as OPs que pertencem a ele (com os
 * apontamentos), tirando-as do sequenciamento. As filas das máquinas afetadas
 * são renumeradas sem buracos, mantendo a ordem das OPs restantes.
 */
@Injectable()
export class DeleteImportedFileUseCase {
  constructor(
    private readonly importedFilesRepository: ImportedFilesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: DeleteImportedFileUseCaseRequest,
  ): Promise<DeleteImportedFileUseCaseResponse> {
    const file = await this.importedFilesRepository.findById(request.file_id);

    if (!file) {
      return left(new ImportedFileNotFoundError());
    }

    const orders =
      await this.productionOrdersRepository.findManyByImportedFiles([
        request.file_id,
      ]);
    const machineIds = [
      ...new Set(orders.map((order) => order.machine_id.toString())),
    ];

    await this.productionOrdersRepository.deleteMany(
      orders.map((order) => order.id.toString()),
    );
    await this.importedFilesRepository.delete(request.file_id);

    for (const machineId of machineIds) {
      const queue = sortByQueuePosition(
        await this.productionOrdersRepository.findPendingByMachine(machineId),
      ).filter((order) => order.sequence > 0);

      queue.forEach((order, index) => order.placeAt(index + 1));
      await this.productionOrdersRepository.saveMany(queue);
    }

    return right({ deleted_orders: orders.length });
  }
}
