import { readFileSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { UsersRepository } from '../src/domain/auth/application/repositories/users-repository.ts';
import { ImportedFilesRepository } from '../src/domain/production/application/repositories/imported-files-repository.ts';
import { MachinesRepository } from '../src/domain/production/application/repositories/machines-repository.ts';
import { ProcessTimesRepository } from '../src/domain/production/application/repositories/process-times-repository.ts';
import { ProductionOrdersRepository } from '../src/domain/production/application/repositories/production-orders-repository.ts';
import { LotSchedulesRepository } from '../src/domain/production/application/repositories/lot-schedules-repository.ts';
import { ProductsRepository } from '../src/domain/production/application/repositories/products-repository.ts';
import { AppModule } from '../src/infra/app.module.ts';
import { PrismaService } from '../src/infra/database/prisma/prisma.service.ts';
import { makePdf } from './factories/make-pdf.ts';
import { makeUser } from './factories/make-user.ts';
import { ImportedFilesRepositoryInMemory } from './repository-in-memory/imported-files-repository-in-memory.ts';
import { MachinesRepositoryInMemory } from './repository-in-memory/machines-repository-in-memory.ts';
import { ProcessTimesRepositoryInMemory } from './repository-in-memory/process-times-repository-in-memory.ts';
import { ProductionOrdersRepositoryInMemory } from './repository-in-memory/production-orders-repository-in-memory.ts';
import { LotSchedulesRepositoryInMemory } from './repository-in-memory/lot-schedules-repository-in-memory.ts';
import { ProductsRepositoryInMemory } from './repository-in-memory/products-repository-in-memory.ts';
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
  let importedFiles: ImportedFilesRepositoryInMemory;
  let processTimes: ProcessTimesRepositoryInMemory;
  let products: ProductsRepositoryInMemory;

  beforeEach(async () => {
    users = new UsersRepositoryInMemory();
    machines = new MachinesRepositoryInMemory();
    orders = new ProductionOrdersRepositoryInMemory();
    importedFiles = new ImportedFilesRepositoryInMemory();
    processTimes = new ProcessTimesRepositoryInMemory();
    products = new ProductsRepositoryInMemory();

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(UsersRepository)
      .useValue(users)
      .overrideProvider(MachinesRepository)
      .useValue(machines)
      .overrideProvider(ProductionOrdersRepository)
      .useValue(orders)
      .overrideProvider(ImportedFilesRepository)
      .useValue(importedFiles)
      .overrideProvider(ProcessTimesRepository)
      .useValue(processTimes)
      .overrideProvider(ProductsRepository)
      .useValue(products)
      .overrideProvider(LotSchedulesRepository)
      .useValue(new LotSchedulesRepositoryInMemory())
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

    expect(imported.body).toMatchObject({
      created: 31,
      updated: 0,
      machines_created: ['PO CNC Bacci Jet 798'],
      catalog: { skipped: [] },
    });
    // A importação cadastra os produtos que ainda não existiam.
    expect(products.items.length).toBe(
      imported.body.catalog.products_created.length,
    );
    expect(products.items.length).toBeGreaterThan(0);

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

  it('PCP digita a sequência de um grupo de OPs', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const server = app.getHttpServer();
    const auth = { type: 'bearer' } as const;

    await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, auth)
      .send({ csv: exampleCsv })
      .expect(200);

    const machineId = machines.items[0].id.toString();
    const before = await request(server)
      .get(`/machines/${machineId}/queue`)
      .auth(pcpToken, auth)
      .expect(200);
    const [first, second, third] = before.body.orders;

    await request(server)
      .put(`/machines/${machineId}/queue/order`)
      .auth(pcpToken, auth)
      .send({ order_ids: [second.id, third.id, first.id] })
      .expect(200);

    const after = await request(server)
      .get(`/machines/${machineId}/queue`)
      .auth(pcpToken, auth)
      .expect(200);

    expect(
      after.body.orders.slice(0, 3).map((order: { id: string }) => order.id),
    ).toEqual([second.id, third.id, first.id]);
    expect(after.body.orders[3].id).toBe(before.body.orders[3].id);

    await request(server)
      .put(`/machines/${machineId}/queue/order`)
      .auth(pcpToken, auth)
      .send({ order_ids: [first.id, first.id] })
      .expect(400);
  });

  it('PCP escolhe outro dia para a OP e pode voltar ao automático', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const server = app.getHttpServer();
    const auth = { type: 'bearer' } as const;

    await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, auth)
      .send({ csv: exampleCsv })
      .expect(200);

    const queue = await request(server)
      .get(`/machines/${machines.items[0].id.toString()}/queue`)
      .auth(pcpToken, auth)
      .expect(200);
    const order = queue.body.orders[0];

    expect(order.planned_date).toBeNull();

    const planned = await request(server)
      .patch(`/production-orders/${order.id}/planned-date`)
      .auth(pcpToken, auth)
      .send({ planned_date: '2026-12-02' })
      .expect(200);

    expect(planned.body.order.planned_date).toBe('2026-12-02');

    await request(server)
      .patch(`/production-orders/${order.id}/planned-date`)
      .auth(pcpToken, auth)
      .send({ planned_date: '02/12/2026' })
      .expect(400);

    const reset = await request(server)
      .patch(`/production-orders/${order.id}/planned-date`)
      .auth(pcpToken, auth)
      .send({ planned_date: null })
      .expect(200);

    expect(reset.body.order.planned_date).toBeNull();

    const [, second, third] = queue.body.orders;

    await request(server)
      .patch('/production-orders/planned-dates')
      .auth(pcpToken, auth)
      .send({
        items: [
          { order_id: second.id, planned_date: '2026-12-03' },
          { order_id: third.id, planned_date: '2026-12-04' },
        ],
      })
      .expect(200);

    const after = await request(server)
      .get(`/machines/${machines.items[0].id.toString()}/queue`)
      .auth(pcpToken, auth)
      .expect(200);
    const plannedById = new Map(
      after.body.orders.map((item: { id: string; planned_date: string }) => [
        item.id,
        item.planned_date,
      ]),
    );

    expect(plannedById.get(second.id)).toBe('2026-12-03');
    expect(plannedById.get(third.id)).toBe('2026-12-04');

    await request(server)
      .patch('/production-orders/planned-dates')
      .auth(pcpToken, auth)
      .send({
        items: [{ order_id: second.id, planned_date: null, on_hold: true }],
      })
      .expect(200);

    const held = await request(server)
      .get(`/machines/${machines.items[0].id.toString()}/queue`)
      .auth(pcpToken, auth)
      .expect(200);

    expect(
      held.body.orders.find((item: { id: string }) => item.id === second.id),
    ).toMatchObject({ on_hold: true, planned_date: null });
  });

  it('PCP cadastra OP na mão e digita a sequência da máquina', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const server = app.getHttpServer();
    const auth = { type: 'bearer' } as const;

    await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, auth)
      .send({ csv: exampleCsv })
      .expect(200);

    const machineId = machines.items[0].id.toString();
    const body = {
      machine_id: machineId,
      number: '90000001',
      product: '8190 - Espelho',
      lot: '1144',
      component: '734224 - Montante',
      dimensions: '1880 x 60 x 29 mm',
      schedule_date: '2026-12-07',
      due_date: '2026-12-11',
      required_qty: 50,
      previous_activity_qty: 50,
      pieces_per_cycle: 1,
      setup_seconds: 600,
      piece_seconds: 20,
    };

    const created = await request(server)
      .post('/production-orders')
      .auth(pcpToken, auth)
      .send(body)
      .expect(201);

    expect(created.body.order).toMatchObject({
      number: '90000001',
      manual: true,
      sequence: 32,
    });

    await request(server)
      .post('/production-orders')
      .auth(pcpToken, auth)
      .send(body)
      .expect(409);

    const queue = await request(server)
      .get(`/machines/${machineId}/queue`)
      .auth(pcpToken, auth)
      .expect(200);
    const [first, second] = queue.body.orders;

    await request(server)
      .put(`/machines/${machineId}/queue/manual`)
      .auth(pcpToken, auth)
      .send({
        items: [
          { order_id: created.body.order.id, planned_date: '2026-12-08' },
          { order_id: second.id, planned_date: null },
          { order_id: first.id, planned_date: null },
        ],
      })
      .expect(200);

    const after = await request(server)
      .get(`/machines/${machineId}/queue`)
      .auth(pcpToken, auth)
      .expect(200);

    expect(
      after.body.orders.slice(0, 3).map((o: { id: string }) => o.id),
    ).toEqual([created.body.order.id, second.id, first.id]);
    expect(after.body.orders[0].planned_date).toBe('2026-12-08');

    await request(server)
      .delete(`/production-orders/${created.body.order.id}`)
      .auth(pcpToken, auth)
      .expect(200);
    await request(server)
      .delete(`/production-orders/${first.id}`)
      .auth(pcpToken, auth)
      .expect(403);
  });

  it('PCP ajusta os tempos da OP e grava no banco de tempos', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const server = app.getHttpServer();
    const auth = { type: 'bearer' } as const;

    await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, auth)
      .send({ csv: exampleCsv })
      .expect(200);

    const machineId = machines.items[0].id.toString();
    const queue = await request(server)
      .get(`/machines/${machineId}/queue`)
      .auth(pcpToken, auth)
      .expect(200);
    const order = queue.body.orders[0];

    await request(server)
      .patch(`/production-orders/${order.id}/times`)
      .auth(pcpToken, auth)
      .send({
        setup_seconds: 900,
        cycle_seconds: 40,
        pieces_per_cycle: 2,
        source: 'CRONOMETRADO',
        notes: 'Cronometrado',
        apply_to_same_component: false,
        save_to_library: true,
      })
      .expect(200);

    const after = await request(server)
      .get(`/machines/${machineId}/queue`)
      .auth(pcpToken, auth)
      .expect(200);

    expect(
      after.body.orders.find((item: { id: string }) => item.id === order.id),
    ).toMatchObject({
      setup_seconds: 900,
      piece_seconds: 20,
      pieces_per_cycle: 2,
      times_overridden: true,
    });

    const library = await request(server)
      .get('/process-times')
      .auth(pcpToken, auth)
      .expect(200);

    expect(library.body.times).toEqual([
      expect.objectContaining({
        component_code: order.component_code,
        cycle_seconds: 40,
        piece_seconds: 20,
        source: 'CRONOMETRADO',
      }),
    ]);

    await request(server)
      .patch(`/production-orders/${order.id}/times`)
      .auth(pcpToken, auth)
      .send({
        setup_seconds: 0,
        cycle_seconds: 0,
        pieces_per_cycle: 1,
        source: 'MANUAL',
        apply_to_same_component: false,
        save_to_library: false,
      })
      .expect(400);
  });

  it('corrigir o realizado para menos recalcula saldo e tempo restante', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const server = app.getHttpServer();
    const auth = { type: 'bearer' } as const;

    await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, auth)
      .send({ csv: exampleCsv })
      .expect(200);

    const queue = await request(server)
      .get(`/machines/${machines.items[0].id.toString()}/queue`)
      .auth(pcpToken, auth)
      .expect(200);
    const order = queue.body.orders[0];

    await request(server)
      .post(`/production-orders/${order.id}/entries`)
      .auth(pcpToken, auth)
      .send({ quantity: order.balance_qty })
      .expect(201);

    const corrected = await request(server)
      .put(`/production-orders/${order.id}/produced`)
      .auth(pcpToken, auth)
      .send({ produced_qty: 40 })
      .expect(200);

    expect(corrected.body.order).toMatchObject({
      produced_qty: 40,
      balance_qty: order.required_qty - 40,
      production_seconds: Math.round(
        (order.required_qty - 40) * order.piece_seconds,
      ),
      completed: false,
    });

    await request(server)
      .put(`/production-orders/${order.id}/produced`)
      .auth(pcpToken, auth)
      .send({ produced_qty: order.required_qty + 1 })
      .expect(400);
  });

  it('PCP move a OP para outra máquina e a reimportação mantém a troca', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const server = app.getHttpServer();
    const auth = { type: 'bearer' } as const;

    await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, auth)
      .send({ csv: exampleCsv })
      .expect(200);

    const jetId = machines.items[0].id.toString();
    const created = await request(server)
      .post('/machines')
      .auth(pcpToken, auth)
      .send({ name: 'Artist B' })
      .expect(201);
    const artistId = created.body.machine.id as string;

    const before = await request(server)
      .get(`/machines/${jetId}/queue`)
      .auth(pcpToken, auth)
      .expect(200);
    const moved = before.body.orders[0];

    const transfer = await request(server)
      .patch(`/production-orders/${moved.id}/machine`)
      .auth(pcpToken, auth)
      .send({ machine_id: artistId })
      .expect(200);

    expect(transfer.body.order).toMatchObject({
      machine_id: artistId,
      original_machine_id: jetId,
      sequence: 1,
    });

    await request(server)
      .patch(`/production-orders/${moved.id}/machine`)
      .auth(pcpToken, auth)
      .send({ machine_id: artistId })
      .expect(400);

    await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, auth)
      .send({ csv: exampleCsv })
      .expect(200);

    const jetQueue = await request(server)
      .get(`/machines/${jetId}/queue`)
      .auth(pcpToken, auth)
      .expect(200);
    const artistQueue = await request(server)
      .get(`/machines/${artistId}/queue`)
      .auth(pcpToken, auth)
      .expect(200);

    expect(jetQueue.body.orders).toHaveLength(30);
    expect(
      jetQueue.body.orders.map((order: { sequence: number }) => order.sequence),
    ).toEqual(Array.from({ length: 30 }, (_, index) => index + 1));
    expect(artistQueue.body.orders).toEqual([
      expect.objectContaining({ id: moved.id, original_machine_id: jetId }),
    ]);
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

  describe('importação por PDF (Mapa de Sequenciamento)', () => {
    const header = [
      'PO CNC Bacci Artist',
      'Data Entrega12/11/2026   QNT',
      'Prog -   Lote   OP   Componente   Dimensoes   m2   Qtd Pendente   Atv. Anterior',
      'Nec   Rea   Sal   PC/ Ciclo   T.Setup   T. Para 1 PC   T.',
      'Produca',
      'o',
    ];
    const mapRow = (op: string, date = '01/11/2026') => [
      '9407 - Criado Mudo 1',
      'Gaveta Harbor |',
      `${date} -`,
      `1147   ${op}   674635 - Trav. Superior   529 x 60 x 19 mm   1,90   60   60,00   60,00   0,00   60,00   1   00:05:00   00:00:10   00:10:00`,
    ];

    it('importa vários PDFs e devolve as OPs criadas', async () => {
      const pcpToken = (await login('pcp@fabrica.test')).body.access_token;

      const response = await request(app.getHttpServer())
        .post('/production-orders/import/pdf')
        .auth(pcpToken, { type: 'bearer' })
        .attach(
          'files',
          makePdf([[...header, ...mapRow('1'), ...mapRow('2')]]),
          'Artist.pdf',
        )
        .attach(
          'files',
          makePdf([
            [
              ...header.map((line) => line.replace('Artist', 'Jet 798')),
              ...mapRow('3'),
            ],
          ]),
          'Jet 798.pdf',
        )
        .expect(200);

      expect(response.body).toEqual({
        created: 3,
        updated: 0,
        machines_created: ['PO CNC Bacci Artist', 'PO CNC Bacci Jet 798'],
        // Mesma peça nas duas máquinas: um produto com uma linha por máquina.
        catalog: {
          products_created: ['9407'],
          products_updated: [],
          components_added: 2,
          components_to_review: 2,
          skipped: [],
        },
        // Máquina detectada pelo conteúdo de cada PDF.
        files: [
          { name: 'Artist.pdf', machines: ['PO CNC Bacci Artist'], orders: 2 },
          {
            name: 'Jet 798.pdf',
            machines: ['PO CNC Bacci Jet 798'],
            orders: 1,
          },
        ],
      });
      expect(products.items[0]).toMatchObject({
        code: '9407',
        name: 'Criado Mudo 1 Gaveta Harbor',
      });
      expect(products.items[0].components).toHaveLength(2);
      expect(orders.items[0]).toMatchObject({
        number: '1',
        product: '9407 - Criado Mudo 1 Gaveta Harbor',
        component: '674635 - Trav. Superior',
        due_date: '2026-11-12',
        gauge: null,
      });
    });

    it('reimportar por PDF mantém a bitola vinda do CSV', async () => {
      const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
      const server = app.getHttpServer();

      await request(server)
        .post('/production-orders/import')
        .auth(pcpToken, { type: 'bearer' })
        .send({ csv: exampleCsv })
        .expect(200);

      const pdfRow = [
        '8190 - Espelho 2000x1015mm - Palm Gr',
        '01/11/2026 -',
        '1144   42045571   734224 - Montante Lat. Espelho Palm Groove   1880 x 60 x 29 mm   6,32   56   56,00   56,00   0,00   56,00   1   00:10:00   00:01:00   00:56:00',
      ];

      const response = await request(server)
        .post('/production-orders/import/pdf')
        .auth(pcpToken, { type: 'bearer' })
        .attach(
          'files',
          makePdf([
            [
              ...header.map((line) => line.replace('Artist', 'Jet 798')),
              ...pdfRow,
            ],
          ]),
          'Jet 798.pdf',
        )
        .expect(200);

      expect(response.body).toMatchObject({ created: 0, updated: 1 });
      expect(
        orders.items.find((order) => order.number === '42045571')?.gauge,
      ).toBe('Ripa de 73x32mm (31,5x68)');
    });

    it('rejeita tudo com 422 indicando arquivo, página e OP', async () => {
      const pcpToken = (await login('pcp@fabrica.test')).body.access_token;

      const response = await request(app.getHttpServer())
        .post('/production-orders/import/pdf')
        .auth(pcpToken, { type: 'bearer' })
        .attach(
          'files',
          makePdf([[...header, ...mapRow('1', '99/99/2026')]]),
          'Artist.pdf',
        )
        .attach('files', Buffer.from('op;maquina\n1;CNC'), 'ops.csv')
        .expect(422);

      expect(response.body.errors).toEqual([
        expect.objectContaining({ source: 'ops.csv', field: 'arquivo' }),
      ]);

      const invalidDate = await request(app.getHttpServer())
        .post('/production-orders/import/pdf')
        .auth(pcpToken, { type: 'bearer' })
        .attach(
          'files',
          makePdf([[...header, ...mapRow('1', '99/99/2026')]]),
          'Artist.pdf',
        )
        .expect(422);

      expect(invalidDate.body.errors).toEqual([
        expect.objectContaining({
          source: 'Artist.pdf, pág. 1, OP 1',
          field: 'programacao',
        }),
      ]);
      expect(orders.items).toHaveLength(0);
    });

    it('400 sem arquivo', async () => {
      const pcpToken = (await login('pcp@fabrica.test')).body.access_token;

      await request(app.getHttpServer())
        .post('/production-orders/import/pdf')
        .auth(pcpToken, { type: 'bearer' })
        .expect(400);
    });
  });

  it('painel: um item por máquina com fila, semana e apontado hoje', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const server = app.getHttpServer();

    await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, { type: 'bearer' })
      .send({ csv: exampleCsv })
      .expect(200);

    const response = await request(server)
      .get('/dashboard')
      .auth(pcpToken, { type: 'bearer' })
      .expect(200);

    expect(response.body.reference_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Padrão: 8,8 h por dia a 80% = 25.344 s.
    expect(response.body.capacity).toEqual({
      daily_hours: 8.8,
      efficiency: 0.8,
      daily_seconds: 25_344,
    });
    expect(response.body.machines[0].plan).toMatchObject({
      workdays: expect.any(Number),
      finish_date: expect.any(String),
    });
    expect(response.body.machines).toHaveLength(1);
    expect(response.body.machines[0]).toMatchObject({
      machine: { name: 'PO CNC Bacci Jet 798' },
      pending: { orders: 31, balance_qty: 4054, area_m2: 216.15 },
      next_order: { number: expect.any(String) },
      produced_today: 0,
      week: {
        from: expect.any(String),
        to: expect.any(String),
        area_m2: expect.any(Number),
      },
    });
  });

  it('lista os arquivos importados e exclui um com as OPs dele', async () => {
    const pcpToken = (await login('pcp@fabrica.test')).body.access_token;
    const server = app.getHttpServer();

    await request(server)
      .post('/production-orders/import')
      .auth(pcpToken, { type: 'bearer' })
      .send({ csv: exampleCsv, file_name: 'exemplo-importacao.csv' })
      .expect(200);

    const listed = await request(server)
      .get('/imports')
      .auth(pcpToken, { type: 'bearer' })
      .expect(200);

    expect(listed.body.files).toEqual([
      expect.objectContaining({
        name: 'exemplo-importacao.csv',
        kind: 'CSV',
        machines: ['PO CNC Bacci Jet 798'],
        orders: 31,
        pending_orders: 31,
        orders_with_production: 0,
      }),
    ]);

    const fileId = listed.body.files[0].id;

    const deleted = await request(server)
      .delete(`/imports/${fileId}`)
      .auth(pcpToken, { type: 'bearer' })
      .expect(200);

    expect(deleted.body).toEqual({ deleted_orders: 31 });
    expect(orders.items).toHaveLength(0);

    await request(server)
      .get(`/machines/${machines.items[0].id.toString()}/queue`)
      .auth(pcpToken, { type: 'bearer' })
      .expect(200)
      .expect((response) => expect(response.body.orders).toEqual([]));

    await request(server)
      .delete(`/imports/${fileId}`)
      .auth(pcpToken, { type: 'bearer' })
      .expect(404);
  });

  it('rotas exigem autenticação', async () => {
    await request(app.getHttpServer()).get('/machines').expect(401);
  });
});
