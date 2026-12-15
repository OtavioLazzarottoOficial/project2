import { Injectable } from '@nestjs/common';
import type { Product } from '../../enterprise/product.ts';

@Injectable()
export abstract class ProductsRepository {
  /** Produtos por código, com as peças. */
  abstract findMany(): Promise<Product[]>;

  abstract findById(id: string): Promise<Product | null>;

  /** Busca pelo código sem diferenciar maiúsculas. */
  abstract findByCode(code: string): Promise<Product | null>;

  /** Cria ou atualiza o produto e substitui as peças. */
  abstract save(product: Product): Promise<void>;

  abstract delete(id: string): Promise<void>;
}
