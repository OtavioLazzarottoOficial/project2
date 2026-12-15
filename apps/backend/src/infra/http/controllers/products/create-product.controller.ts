import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CreateProductUseCase } from '../../../../domain/production/application/usecases/products-usecases.ts';
import { Roles } from '../../../auth/roles.ts';
import { toHttpException } from '../../errors/to-http-exception.ts';
import { ZodValidationPipe } from '../../pipes/zod-validation-pipe.ts';
import { ProductPresenter } from '../../presenters/product-presenter.ts';
import {
  productBodySchema,
  toProductRequest,
  type ProductBody,
} from './product-body-schema.ts';

@Controller('products')
export class CreateProductController {
  constructor(private readonly createProduct: CreateProductUseCase) {}

  @Post()
  @HttpCode(201)
  @Roles('PCP')
  async handle(
    @Body(new ZodValidationPipe(productBodySchema)) body: ProductBody,
  ) {
    const result = await this.createProduct.execute(toProductRequest(body));

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { product: ProductPresenter.toHTTP(result.value.product) };
  }
}
