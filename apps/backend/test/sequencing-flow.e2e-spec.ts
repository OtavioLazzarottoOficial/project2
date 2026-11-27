import { readFileSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { UsersRepository } from '../src/domain/auth/application/repositories/users-repository.ts';
import { MachinesRepository } from '../src/domain/production/application/repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../src/domain/production/application/repositories/production-orders-repository.ts';
import { AppModule } from '../src/infra/app.module.ts';
import { PrismaService } from '../src/infra/database/prisma/prisma.service.ts';
import { makeUser } from './factories/make-user.ts';
import { MachinesRepositoryInMemory } from './repository-in-memory/machines-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from './repository-in-memory/production-orders-repository-in-memory.ts';
import { UsersRepositoryInMemory } from './repository-in-memory/users-repository-in-memory.ts';

const exampleCsv = readFileSync(
  new URL('../../../docs/exemplo-importacao.csv', import.meta.url),
  'utf8',
);

describe('fluxo de sequenciamento (e2e, repositórios em memória)', () => {
  let app: INestApplication;
  let users: UsersRepositoryInMemory;
  let machines: MachinesRepositoryInMemory;
  let orders: ProductionOrdersRepositoryInMemory;

  beforeEach(async () => {
    users = new UsersRepositoryInMemory();
    machines = new MachinesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(UsersRepository)
      .useValue(users)
      .overrideProvider(MachinesRepository)
      .useValue(machines)
      .overrideProvider(ProductionOrdersRepository)
      .useValue(orders)
      .compile();

    app = module.createNestApplication();
    await app.init();

    users.items.push(
      makeUser({
        email: 'pcp@fabrica.test',
        password_hash: await hash('senha-forte', 4),
        role: 'PCP',
      }),
    );
  });

  afterEach(async () => {
    await app.close();
  });

  async function login(email: string, password = 'senha-forte') {
    const response = await request(app.getHttpServer())
      .post('/sessions')
      .send({ email, password });

    return response;
  }

  it('login: 200 com token e 401 com senha errada', async () => {
    const ok = await login('pcp@fabrica.test');

    expect(ok.status).toBe(200);
    expect(ok.body.access_token).toEqual(expect.any(String));

    const wrong = await login('pcp@fabrica.test', 'errada');

    expect(wrong.status).toBe(401);
    expect(wrong.body.access_token).toBeUndefined();
  });

  it('PCP importa, sequencia, consulta o mapa; operador vê a fila e aponta', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const server = app.getHttpServer();

    const imported = await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, { type: 'bearer' })
      .send({ csv: exampleCsv })
      .expect(200);

    expect(imported.body).toEqual({
      created: 31,
      updated: 0,
      machines_created: ['PO CNC Bacci Jet 798'],
    });

    const machineId = machines.items[0].id.toString();

    await request(server)
      .post(`/machines/${machineId}/sequence`)
      .auth(pcpToken, { type: 'bearer' })
      .expect(200);

    const map = await request(server)
      .get(`/machines/${machineId}/map?from=2026-11-01&to=2026-11-27`)
      .auth(pcpToken, { type: 'bearer' })
      .expect(200);

    expect(map.body.totals.required_qty).toBe(4054);
    expect(map.body.totals.production_seconds).toBe(105560);
    expect(map.body.groups).toHaveLength(9);
    expect(map.body.by_lot).toHaveLength(13);

    const createdOperator = await request(server)
      .post('/users')
      .auth(pcpToken, { type: 'bearer' })
      .send({
        name: 'Operador CNC',
        email: 'op@fabrica.test',
        password: 'senha-forte',
        role: 'OPERADOR',
        machine_id: machineId,
      })
      .expect(201);

    expect(createdOperator.body.user).not.toHaveProperty('password_hash');

    const operatorToken = (await login('op@fabrica.test')).body.access_token;

    const queue = await request(server)
      .get(`/machines/${machineId}/queue`)
      .auth(operatorToken, { type: 'bearer' })
      .expect(200);

    expect(queue.body.orders).toHaveLength(31);

    const first = queue.body.orders[0];

    expect(first.due_date).toBe('2026-11-12');

    const entry = await request(server)
      .post(`/production-orders/${first.id}/entries`)
      .auth(operatorToken, { type: 'bearer' })
      .send({ quantity: 20 })
      .expect(201);

    expect(entry.body.order).toMatchObject({
      produced_qty: 20,
      balance_qty: 36,
    });

    await request(server)
      .post(`/production-orders/${first.id}/entries`)
      .auth(operatorToken, { type: 'bearer' })
      .send({ quantity: 999 })
      .expect(400);

    await request(server)
      .post('/production-orders/import')
      .auth(operatorToken, { type: 'bearer' })
      .send({ csv: exampleCsv })
      .expect(403);

    await request(server)
      .get(`/machines/${machineId}/map?from=2026-11-01&to=2026-11-27`)
      .auth(operatorToken, { type: 'bearer' })
      .expect(403);
  });

  it('importação inválida devolve 422 com erros por linha', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const invalid = exampleCsv.replace('12/11/2026', '99/99/2026');

    const response = await request(app.getHttpServer())
      .post('/production-orders/import')
      .auth(pcpToken, { type: 'bearer' })
      .send({ csv: invalid })
      .expect(422);

    expect(response.body.errors[0]).toMatchObject({
      line: 2,
      field: 'data_entrega',
    });
    expect(orders.items).toHaveLength(0);
  });

  it('rotas exigem autenticação', async () => {
    await request(app.getHttpServer()).get('/machines').expect(401);
  });
});
