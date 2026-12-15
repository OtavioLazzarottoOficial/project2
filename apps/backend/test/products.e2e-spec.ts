import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UsersRepository } from '../src/domain/auth/application/repositories/users-repository.ts';
import { MachinesRepository } from '../src/domain/production/application/repositories/machines-repository.ts';
import { ProductsRepository } from '../src/domain/production/application/repositories/products-repository.ts';
import type { Machine } from '../src/domain/production/enterprise/machine.ts';
import { AppModule } from '../src/infra/app.module.ts';
import { PrismaService } from '../src/infra/database/prisma/prisma.service.ts';
import { makeMachine } from './factories/make-machine.ts';
import { makeUser } from './factories/make-user.ts';
import { MachinesRepositoryInMemory } from './repository-in-memory/machines-repository-in-memory.ts';
import { ProductsRepositoryInMemory } from './repository-in-memory/products-repository-in-memory.ts';
import { UsersRepositoryInMemory } from './repository-in-memory/users-repository-in-memory.ts';

describe('cadastro de produtos (e2e, repositórios em memória)', () => {
  let app: INestApplication;
  let users: UsersRepositoryInMemory;
  let machines: MachinesRepositoryInMemory;
  let products: ProductsRepositoryInMemory;
  let cnc: Machine;

  beforeEach(async () => {
    users = new UsersRepositoryInMemory();
    machines = new MachinesRepositoryInMemory();
    products = new ProductsRepositoryInMemory();

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(UsersRepository)
      .useValue(users)
      .overrideProvider(MachinesRepository)
      .useValue(machines)
      .overrideProvider(ProductsRepository)
      .useValue(products)
      .compile();

    app = module.createNestApplication();
    await app.init();

    cnc = makeMachine({ name: 'PO CNC Bacci Jet 798' });
    machines.items.push(cnc);

    const password_hash = await hash('senha-forte', 4);

    users.items.push(
      makeUser({ email: 'pcp@fabrica.test', password_hash, role: 'PCP' }),
      makeUser({
        email: 'op@fabrica.test',
        password_hash,
        role: 'OPERADOR',
        machine_id: cnc.id,
      }),
    );
  });

  afterEach(async () => {
    await app.close();
  });

  async function token(email: string) {
    const response = await request(app.getHttpServer())
      .post('/sessions')
      .send({ email, password: 'senha-forte' });

    return response.body.access_token as string;
  }

  function body(overrides: Record<string, unknown> = {}) {
    return {
      code: '9685A',
      name: 'Cômoda 6 Gavetas Grain Montauk',
      components: [
        {
          component_code: '691620',
          component: 'Travessa Frontal',
          length_mm: 704,
          width_mm: 88,
          thickness_mm: 33,
          quantity_per_product: 2,
          gauge: 'Finger 19mm',
          machine_id: cnc.id.toString(),
          setup_seconds: 1600,
          piece_seconds: 33,
          pieces_per_cycle: 1,
        },
      ],
      ...overrides,
    };
  }

  it('PCP cadastra, consulta, edita e exclui um produto', async () => {
    const pcp = await token('pcp@fabrica.test');
    const server = app.getHttpServer();

    const created = await request(server)
      .post('/products')
      .auth(pcp, { type: 'bearer' })
      .send(body())
      .expect(201);

    const product = created.body.product;

    expect(product).toMatchObject({
      code: '9685A',
      active: true,
      components: [
        {
          component_code: '691620',
          dimensions: '704 x 88 x 33 mm',
          machine_id: cnc.id.toString(),
          setup_seconds: 1600,
          piece_seconds: 33,
        },
      ],
    });

    await request(server)
      .post('/products')
      .auth(pcp, { type: 'bearer' })
      .send(body({ code: '9685a' }))
      .expect(409);

    const list = await request(server)
      .get('/products')
      .auth(pcp, { type: 'bearer' })
      .expect(200);

    expect(list.body.products).toHaveLength(1);

    const updated = await request(server)
      .put(`/products/${product.id}`)
      .auth(pcp, { type: 'bearer' })
      .send(
        body({
          active: false,
          components: [
            {
              ...body().components[0],
              id: product.components[0].id,
              piece_seconds: 40,
            },
          ],
        }),
      )
      .expect(200);

    expect(updated.body.product.active).toBe(false);
    expect(updated.body.product.components[0]).toMatchObject({
      id: product.components[0].id,
      piece_seconds: 40,
    });

    await request(server)
      .get(`/products/${product.id}`)
      .auth(pcp, { type: 'bearer' })
      .expect(200);

    await request(server)
      .delete(`/products/${product.id}`)
      .auth(pcp, { type: 'bearer' })
      .expect(200);

    await request(server)
      .get(`/products/${product.id}`)
      .auth(pcp, { type: 'bearer' })
      .expect(404);
  });

  it('entrada inválida e máquina inexistente não gravam nada', async () => {
    const pcp = await token('pcp@fabrica.test');
    const server = app.getHttpServer();

    await request(server)
      .post('/products')
      .auth(pcp, { type: 'bearer' })
      .send(body({ code: '' }))
      .expect(400);

    await request(server)
      .post('/products')
      .auth(pcp, { type: 'bearer' })
      .send(
        body({
          components: [
            {
              ...body().components[0],
              machine_id: '00000000-0000-4000-8000-000000000000',
            },
          ],
        }),
      )
      .expect(404);

    expect(products.items).toHaveLength(0);
  });

  it('só o PCP acessa e as rotas exigem autenticação', async () => {
    const operator = await token('op@fabrica.test');

    await request(app.getHttpServer())
      .get('/products')
      .auth(operator, { type: 'bearer' })
      .expect(403);

    await request(app.getHttpServer()).get('/products').expect(401);
  });
});
