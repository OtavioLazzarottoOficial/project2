import { Controller, Delete, Get, Param } from '@nestjs/common';
import z from 'zod';
import { DeleteImportedFileUseCase } from '../../../domain/production/application/usecases/delete-imported-file-usecase.ts';
import { ListImportedFilesUseCase } from '../../../domain/production/application/usecases/list-imported-files-usecase.ts';
import { Roles } from '../../auth/roles.ts';
import { toHttpException } from '../errors/to-http-exception.ts';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.ts';

const idParamSchema = z.uuid();

@Controller('imports')
export class ImportedFilesController {
  constructor(
    private readonly listFiles: ListImportedFilesUseCase,
    private readonly deleteFile: DeleteImportedFileUseCase,
  ) {}

  /** Arquivos importados (PDF/CSV), mais recentes primeiro. */
  @Get()
  @Roles('PCP')
  async list() {
    const result = await this.listFiles.execute();

    if (result.isLeft()) {
      throw new Error('Falha inesperada ao listar os arquivos importados.');
    }

    return {
      files: result.value.files.map((item) => ({
        id: item.file.id.toString(),
        name: item.file.name,
        kind: item.file.kind,
        machines: item.file.machines,
        created_at: item.file.created_at.toISOString(),
        orders: item.orders,
        pending_orders: item.pending_orders,
        orders_with_production: item.orders_with_production,
        produced_qty: item.produced_qty,
      })),
    };
  }

  /** Exclui o arquivo e as OPs dele (com apontamentos), tirando-as da fila. */
  @Delete(':id')
  @Roles('PCP')
  async remove(@Param('id', new ZodValidationPipe(idParamSchema)) id: string) {
    const result = await this.deleteFile.execute({ file_id: id });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return result.value;
  }
}
