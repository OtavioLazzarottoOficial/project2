import { Body, Controller, Param, Put } from '@nestjs/common';
import { UpdateProductUseCase } from '../../../../domain/production/application/usecases/products-usecases.ts';
import { Roles } from '../../../auth/roles.ts';
import { toHttpException } from '../../errors/to-http-exception.ts';
import { ZodValidationPipe } from '../../pipes/zod-validation-pipe.ts';
import { ProductPresenter } from '../../presenters/product-presenter.ts';
import {
  productBodySchema,
  productIdParamSchema,
  toProductRequest,
  type ProductBody,
} from './product-body-schema.ts';

/** Substitui os dados e a lista de peças do produto. */
@Controller('products')
export class UpdateProductController {
  constructor(private readonly updateProduct: UpdateProductUseCase) {}

  @Put(':id')
  @Roles('PCP')
  async handle(
    @Param('id', new ZodValidationPipe(productIdParamSchema)) id: string,
    @Body(new ZodValidationPipe(productBodySchema)) body: ProductBody,
  ) {
    const result = await this.updateProduct.execute({
      ...toProductRequest(body),
      id,
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { product: ProductPresenter.toHTTP(result.value.product) };
  }
}
