import { ProductsRepository } from '../../src/domain/production/application/repositories/products-repository.ts';
import type { Product } from '../../src/domain/production/enterprise/product.ts';

export class ProductsRepositoryInMemory implements ProductsRepository {
  items: Product[] = [];

  async findMany(): Promise<Product[]> {
    return [...this.items].sort((a, b) => a.code.localeCompare(b.code));
  }

  async findById(id: string): Promise<Product | null> {
    return this.items.find((item) => item.id.toString() === id) ?? null;
  }

  async findByCode(code: string): Promise<Product | null> {
    const normalized = code.trim().toLowerCase();

    return (
      this.items.find((item) => item.code.toLowerCase() === normalized) ?? null
    );
  }

  async save(product: Product): Promise<void> {
    const index = this.items.findIndex((item) => item.equals(product));

    if (index >= 0) this.items[index] = product;
    else this.items.push(product);
  }

  async delete(id: string): Promise<void> {
    this.items = this.items.filter((item) => item.id.toString() !== id);
  }
}
