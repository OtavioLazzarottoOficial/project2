import { Inject, Injectable } from '@nestjs/common';
import { ProductsRepository } from '../../../../domain/production/application/repositories/products-repository.ts';
import type { Product } from '../../../../domain/production/enterprise/product.ts';
import { PrismaProductMapper } from '../mappers/prisma-product-mapper.ts';
import { PrismaService } from '../prisma.service.ts';

const include = { components: true } as const;

@Injectable()
export class PrismaProductsRepository implements ProductsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findMany(): Promise<Product[]> {
    const raws = await this.prisma.product.findMany({
      include,
      orderBy: { code: 'asc' },
    });

    return raws.map((raw) => PrismaProductMapper.toDomain(raw));
  }

  async findById(id: string): Promise<Product | null> {
    const raw = await this.prisma.product.findUnique({
      where: { id },
      include,
    });

    return raw ? PrismaProductMapper.toDomain(raw) : null;
  }

  async findByCode(code: string): Promise<Product | null> {
    const raw = await this.prisma.product.findFirst({
      where: { code: { equals: code.trim(), mode: 'insensitive' } },
      include,
    });

    return raw ? PrismaProductMapper.toDomain(raw) : null;
  }

  /** Grava o produto e troca as peças numa transação. */
  async save(product: Product): Promise<void> {
    const { id, ...data } = PrismaProductMapper.toPrisma(product);
    const components = PrismaProductMapper.componentsToPrisma(product);

    await this.prisma.$transaction([
      this.prisma.product.upsert({
        where: { id },
        create: { id, ...data },
        update: data,
      }),
      this.prisma.productComponent.deleteMany({ where: { product_id: id } }),
      this.prisma.productComponent.createMany({ data: components }),
    ]);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.product.deleteMany({ where: { id } });
  }
}
