import { Controller, Get } from '@nestjs/common';
import { ListProductsUseCase } from '../../../../domain/production/application/usecases/products-usecases.ts';
import { Roles } from '../../../auth/roles.ts';
import { ProductPresenter } from '../../presenters/product-presenter.ts';

@Controller('products')
export class ListProductsController {
  constructor(private readonly listProducts: ListProductsUseCase) {}

  @Get()
  @Roles('PCP')
  async handle() {
    const result = await this.listProducts.execute();

    if (result.isLeft()) {
      throw new Error('Falha inesperada ao listar os produtos.');
    }

    return {
      products: result.value.products.map((product) =>
        ProductPresenter.toHTTP(product),
      ),
    };
  }
}
