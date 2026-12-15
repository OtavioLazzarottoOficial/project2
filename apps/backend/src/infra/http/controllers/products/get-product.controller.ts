import { Controller, Get, Param } from '@nestjs/common';
import { GetProductUseCase } from '../../../../domain/production/application/usecases/products-usecases.ts';
import { Roles } from '../../../auth/roles.ts';
import { toHttpException } from '../../errors/to-http-exception.ts';
import { ZodValidationPipe } from '../../pipes/zod-validation-pipe.ts';
import { ProductPresenter } from '../../presenters/product-presenter.ts';
import { productIdParamSchema } from './product-body-schema.ts';

@Controller('products')
export class GetProductController {
  constructor(private readonly getProduct: GetProductUseCase) {}

  @Get(':id')
  @Roles('PCP')
  async handle(
    @Param('id', new ZodValidationPipe(productIdParamSchema)) id: string,
  ) {
    const result = await this.getProduct.execute(id);

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { product: ProductPresenter.toHTTP(result.value.product) };
  }
}
