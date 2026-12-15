import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import type { InvalidProductError } from '../../enterprise/errors/invalid-product-error.ts';
import { Product, type ProductDetails } from '../../enterprise/product.ts';
import {
  ProductComponent,
  type ProductComponentInput,
} from '../../enterprise/product-component.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { ProductCodeAlreadyInUseError } from '../errors/product-code-already-in-use-error.ts';
import { ProductNotFoundError } from '../errors/product-not-found-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductsRepository } from '../repositories/products-repository.ts';

/** Peça como chega do formulário; `id` mantém a peça ao editar. */
export interface ProductComponentRequest extends Omit<
  ProductComponentInput,
  'machine_id'
> {
  id?: string;
  machine_id: string;
}

export interface ProductRequest extends Omit<ProductDetails, 'active'> {
  active?: boolean;
  components: ProductComponentRequest[];
}

type ProductError =
  InvalidProductError | MachineNotFoundError | ProductCodeAlreadyInUseError;

/** Valida as máquinas e monta as peças (todas ou nenhuma). */
async function buildComponents(
  machinesRepository: MachinesRepository,
  requests: ProductComponentRequest[],
  current: ProductComponent[] = [],
): Promise<
  Either<InvalidProductError | MachineNotFoundError, ProductComponent[]>
> {
  const machineIds = [...new Set(requests.map((item) => item.machine_id))];

  for (const machine_id of machineIds) {
    const machine = await machinesRepository.findById(machine_id);

    if (!machine) {
      return left(new MachineNotFoundError());
    }
  }

  const currentIds = new Set(current.map((item) => item.id.toString()));
  const components: ProductComponent[] = [];

  for (const { id, machine_id, ...input } of requests) {
    const result = ProductComponent.create(
      { ...input, machine_id: new UniqueEntityID(machine_id) },
      id && currentIds.has(id) ? new UniqueEntityID(id) : undefined,
    );

    if (result.isLeft()) return left(result.value);

    components.push(result.value);
  }

  return right(components);
}

/** Catálogo de produtos do PCP. */
@Injectable()
export class ListProductsUseCase {
  constructor(private readonly productsRepository: ProductsRepository) {}

  async execute(): Promise<Either<null, { products: Product[] }>> {
    return right({ products: await this.productsRepository.findMany() });
  }
}

@Injectable()
export class GetProductUseCase {
  constructor(private readonly productsRepository: ProductsRepository) {}

  async execute(
    id: string,
  ): Promise<Either<ProductNotFoundError, { product: Product }>> {
    const product = await this.productsRepository.findById(id);

    if (!product) return left(new ProductNotFoundError());

    return right({ product });
  }
}

/** Cadastra o produto com as peças, a máquina e os tempos de cada uma. */
@Injectable()
export class CreateProductUseCase {
  constructor(
    private readonly productsRepository: ProductsRepository,
    private readonly machinesRepository: MachinesRepository,
  ) {}

  async execute(
    request: ProductRequest,
  ): Promise<Either<ProductError, { product: Product }>> {
    const components = await buildComponents(
      this.machinesRepository,
      request.components,
    );

    if (components.isLeft()) return left(components.value);

    const result = Product.create({
      code: request.code,
      name: request.name,
      active: request.active ?? true,
      components: components.value,
    });

    if (result.isLeft()) return left(result.value);

    const sameCode = await this.productsRepository.findByCode(
      result.value.code,
    );

    if (sameCode) return left(new ProductCodeAlreadyInUseError());

    await this.productsRepository.save(result.value);

    return right({ product: result.value });
  }
}

/** Corrige os dados do produto e substitui a lista de peças. */
@Injectable()
export class UpdateProductUseCase {
  constructor(
    private readonly productsRepository: ProductsRepository,
    private readonly machinesRepository: MachinesRepository,
  ) {}

  async execute(
    request: ProductRequest & { id: string },
  ): Promise<
    Either<ProductError | ProductNotFoundError, { product: Product }>
  > {
    const product = await this.productsRepository.findById(request.id);

    if (!product) return left(new ProductNotFoundError());

    const components = await buildComponents(
      this.machinesRepository,
      request.components,
      product.components,
    );

    if (components.isLeft()) return left(components.value);

    const sameCode = await this.productsRepository.findByCode(request.code);

    if (sameCode && !sameCode.equals(product)) {
      return left(new ProductCodeAlreadyInUseError());
    }

    const result = product.update(
      {
        code: request.code,
        name: request.name,
        active: request.active ?? product.active,
      },
      components.value,
    );

    if (result.isLeft()) return left(result.value);

    await this.productsRepository.save(product);

    return right({ product });
  }
}

@Injectable()
export class DeleteProductUseCase {
  constructor(private readonly productsRepository: ProductsRepository) {}

  async execute(id: string): Promise<Either<ProductNotFoundError, null>> {
    const product = await this.productsRepository.findById(id);

    if (!product) return left(new ProductNotFoundError());

    await this.productsRepository.delete(id);

    return right(null);
  }
}
