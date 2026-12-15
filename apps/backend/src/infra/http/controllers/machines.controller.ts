import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import z from 'zod';
import { CreateMachineUseCase } from '../../../domain/production/application/usecases/create-machine-usecase.ts';
import { FetchMachineQueueUseCase } from '../../../domain/production/application/usecases/fetch-machine-queue-usecase.ts';
import { FetchSequencingMapUseCase } from '../../../domain/production/application/usecases/fetch-sequencing-map-usecase.ts';
import { ListMachinesUseCase } from '../../../domain/production/application/usecases/list-machines-usecase.ts';
import { RenameMachineUseCase } from '../../../domain/production/application/usecases/rename-machine-usecase.ts';
import { ManualSequenceUseCase } from '../../../domain/production/application/usecases/manual-sequence-usecase.ts';
import { ReorderMachineQueueUseCase } from '../../../domain/production/application/usecases/reorder-machine-queue-usecase.ts';
import { SequenceMachineOrdersUseCase } from '../../../domain/production/application/usecases/sequence-machine-orders-usecase.ts';
import { CurrentUser } from '../../auth/current-user-decorator.ts';
import type { UserPayload } from '../../auth/jwt.strategy.ts';
import { Roles } from '../../auth/roles.ts';
import { EnvService } from '../../env/env.service.ts';
import { toHttpException } from '../errors/to-http-exception.ts';
import { capacityToHTTP, factoryCapacity } from '../factory-capacity.ts';
import { todayIn } from '../factory-date.ts';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.ts';
import { MachinePresenter } from '../presenters/machine-presenter.ts';
import { ProductionOrderPresenter } from '../presenters/production-order-presenter.ts';
import { SequencingMapPresenter } from '../presenters/sequencing-map-presenter.ts';

const machineBodySchema = z.object({ name: z.string() });
const idParamSchema = z.uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use AAAA-MM-DD.');
const mapQuerySchema = z.object({ from: isoDate, to: isoDate });

const queueOrderBodySchema = z.object({
  /** OPs na nova ordem; ocupam as mesmas posições da fila que já tinham. */
  order_ids: z.array(z.uuid()).min(1).max(500),
  /** Fixa estas OPs no dia para que a ordem valha no plano por entrega. */
  pin: z
    .object({ date: z.iso.date(), order_ids: z.array(z.uuid()).max(500) })
    .optional(),
});

type MachineBody = z.infer<typeof machineBodySchema>;
type QueueOrderBody = z.infer<typeof queueOrderBodySchema>;

const manualSequenceBodySchema = z.object({
  items: z
    .array(
      z.object({
        order_id: z.uuid(),
        /** "AAAA-MM-DD"; null = automático (pela entrega). */
        planned_date: z.iso.date().nullable(),
      }),
    )
    .min(1)
    .max(1000),
});

type ManualSequenceBody = z.infer<typeof manualSequenceBodySchema>;
type MapQuery = z.infer<typeof mapQuerySchema>;

@Controller('machines')
export class MachinesController {
  constructor(
    private readonly listMachines: ListMachinesUseCase,
    private readonly createMachine: CreateMachineUseCase,
    private readonly renameMachine: RenameMachineUseCase,
    private readonly fetchQueue: FetchMachineQueueUseCase,
    private readonly sequenceOrders: SequenceMachineOrdersUseCase,
    private readonly reorderQueue: ReorderMachineQueueUseCase,
    private readonly manualSequence: ManualSequenceUseCase,
    private readonly fetchMap: FetchSequencingMapUseCase,
    @Inject(EnvService) private readonly env: EnvService,
  ) {}

  private today() {
    return todayIn(this.env.get('FACTORY_TIMEZONE'));
  }

  @Get()
  async list() {
    const result = await this.listMachines.execute();

    if (result.isLeft()) {
      throw new Error('Falha inesperada ao listar máquinas.');
    }

    return {
      machines: result.value.machines.map((machine) =>
        MachinePresenter.toHTTP(machine),
      ),
    };
  }

  @Post()
  @Roles('PCP')
  async create(
    @Body(new ZodValidationPipe(machineBodySchema)) body: MachineBody,
  ) {
    const result = await this.createMachine.execute(body);

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { machine: MachinePresenter.toHTTP(result.value.machine) };
  }

  @Patch(':id')
  @Roles('PCP')
  async rename(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(machineBodySchema)) body: MachineBody,
  ) {
    const result = await this.renameMachine.execute({
      machine_id: id,
      name: body.name,
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { machine: MachinePresenter.toHTTP(result.value.machine) };
  }

  @Get(':id/queue')
  async queue(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentUser() current: UserPayload,
  ) {
    const result = await this.fetchQueue.execute({
      machine_id: id,
      requester: {
        user_id: current.sub,
        role: current.role,
        machine_id: current.machine_id,
      },
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    const today = this.today();

    return {
      machine: MachinePresenter.toHTTP(result.value.machine),
      reference_date: today,
      capacity: capacityToHTTP(factoryCapacity(this.env)),
      orders: ProductionOrderPresenter.queueToHTTP(result.value.orders, today),
    };
  }

  @Post(':id/sequence')
  @HttpCode(200)
  @Roles('PCP')
  async sequence(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
  ) {
    const result = await this.sequenceOrders.execute({ machine_id: id });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return {
      orders: ProductionOrderPresenter.queueToHTTP(
        result.value.orders,
        this.today(),
      ),
    };
  }

  /** Sequência digitada pelo PCP para um grupo de OPs (ex.: as de um dia). */
  @Put(':id/queue/order')
  @Roles('PCP')
  async reorder(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(queueOrderBodySchema)) body: QueueOrderBody,
  ) {
    const result = await this.reorderQueue.execute({
      machine_id: id,
      order_ids: body.order_ids,
      pin: body.pin,
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return {
      orders: ProductionOrderPresenter.queueToHTTP(
        result.value.orders,
        this.today(),
      ),
    };
  }

  /** Sequenciamento digitado na mão: ordem da fila inteira e dia de cada OP. */
  @Put(':id/queue/manual')
  @Roles('PCP')
  async manual(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(manualSequenceBodySchema)) body: ManualSequenceBody,
  ) {
    const result = await this.manualSequence.execute({ machine_id: id, items: body.items });

    if (result.isLeft()) throw toHttpException(result.value);

    return { saved: result.value.orders.length };
  }

  @Get(':id/map')
  @Roles('PCP')
  async map(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Query(new ZodValidationPipe(mapQuerySchema)) query: MapQuery,
  ) {
    const reference_date = this.today();
    const result = await this.fetchMap.execute({
      machine_id: id,
      from: query.from,
      to: query.to,
      reference_date,
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return SequencingMapPresenter.toHTTP({
      machine: result.value.machine,
      map: result.value.map,
      from: query.from,
      to: query.to,
      reference_date,
    });
  }
}
