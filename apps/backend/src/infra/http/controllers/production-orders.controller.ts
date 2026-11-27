import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import z from 'zod';
import { ImportProductionOrdersUseCase } from '../../../domain/production/application/usecases/import-production-orders-usecase.ts';
import { MoveProductionOrderUseCase } from '../../../domain/production/application/usecases/move-production-order-usecase.ts';
import { RegisterProductionUseCase } from '../../../domain/production/application/usecases/register-production-usecase.ts';
import { CurrentUser } from '../../auth/current-user-decorator.ts';
import type { UserPayload } from '../../auth/jwt.strategy.ts';
import { Roles } from '../../auth/roles.ts';
import { parseCsv } from '../../csv/parse-csv.ts';
import { EnvService } from '../../env/env.service.ts';
import { toHttpException } from '../errors/to-http-exception.ts';
import { todayIn } from '../factory-date.ts';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.ts';
import { ProductionOrderPresenter } from '../presenters/production-order-presenter.ts';

const importBodySchema = z.object({
  /** Conteúdo do arquivo CSV já decodificado pelo navegador. */
  csv: z.string().min(1, 'O arquivo está vazio.'),
});

const positionBodySchema = z.object({ position: z.number().int().min(1) });
const entryBodySchema = z.object({ quantity: z.number().int().positive() });
const idParamSchema = z.uuid();

type ImportBody = z.infer<typeof importBodySchema>;
type PositionBody = z.infer<typeof positionBodySchema>;
type EntryBody = z.infer<typeof entryBodySchema>;

@Controller('production-orders')
export class ProductionOrdersController {
  constructor(
    private readonly importOrders: ImportProductionOrdersUseCase,
    private readonly moveOrder: MoveProductionOrderUseCase,
    private readonly registerProduction: RegisterProductionUseCase,
    @Inject(EnvService) private readonly env: EnvService,
  ) {}

  @Post('import')
  @HttpCode(200)
  @Roles('PCP')
  async import(
    @Body(new ZodValidationPipe(importBodySchema)) body: ImportBody,
  ) {
    const result = await this.importOrders.execute({
      rows: parseCsv(body.csv),
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return result.value;
  }

  @Patch(':id/position')
  @Roles('PCP')
  async move(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(positionBodySchema)) body: PositionBody,
  ) {
    const result = await this.moveOrder.execute({
      order_id: id,
      position: body.position,
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { moved: true };
  }

  @Post(':id/entries')
  async register(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(entryBodySchema)) body: EntryBody,
    @CurrentUser() current: UserPayload,
  ) {
    const result = await this.registerProduction.execute({
      order_id: id,
      quantity: body.quantity,
      requester: {
        user_id: current.sub,
        role: current.role,
        machine_id: current.machine_id,
      },
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    const { order, entry } = result.value;

    return {
      entry: {
        id: entry.id.toString(),
        quantity: entry.quantity,
        created_at: entry.created_at.toISOString(),
      },
      order: ProductionOrderPresenter.toHTTP(
        order,
        todayIn(this.env.get('FACTORY_TIMEZONE')),
      ),
    };
  }
}
