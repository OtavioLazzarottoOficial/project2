import { Controller, Delete, Param } from '@nestjs/common';
import { DeleteProductUseCase } from '../../../../domain/production/application/usecases/products-usecases.ts';
import { Roles } from '../../../auth/roles.ts';
import { toHttpException } from '../../errors/to-http-exception.ts';
import { ZodValidationPipe } from '../../pipes/zod-validation-pipe.ts';
import { productIdParamSchema } from './product-body-schema.ts';

@Controller('products')
export class DeleteProductController {
  constructor(private readonly deleteProduct: DeleteProductUseCase) {}

  @Delete(':id')
  @Roles('PCP')
  async handle(
    @Param('id', new ZodValidationPipe(productIdParamSchema)) id: string,
  ) {
    const result = await this.deleteProduct.execute(id);

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { deleted: true };
  }
}
