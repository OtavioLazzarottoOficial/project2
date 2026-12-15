import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import z from 'zod';
import {
  DeleteProcessTimeUseCase,
  ListProcessTimesUseCase,
  UpdateProcessTimeUseCase,
} from '../../../domain/production/application/usecases/process-times-usecases.ts';
import { CurrentUser } from '../../auth/current-user-decorator.ts';
import type { UserPayload } from '../../auth/jwt.strategy.ts';
import { Roles } from '../../auth/roles.ts';
import { toHttpException } from '../errors/to-http-exception.ts';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.ts';
import { ProcessTimePresenter } from '../presenters/process-time-presenter.ts';

const idParamSchema = z.uuid();

export const processTimeValuesSchema = z.object({
  setup_seconds: z.number().min(0).max(86_400),
  cycle_seconds: z.number().positive().max(86_400),
  pieces_per_cycle: z.number().int().min(1).max(10_000),
  source: z.enum(['MANUAL', 'CRONOMETRADO']),
  notes: z.string().trim().max(500).nullable().optional(),
});

type ProcessTimeBody = z.infer<typeof processTimeValuesSchema>;

/** Banco de tempos do PCP (setup e ciclo por componente em cada máquina). */
@Controller('process-times')
export class ProcessTimesController {
  constructor(
    private readonly listTimes: ListProcessTimesUseCase,
    private readonly updateTime: UpdateProcessTimeUseCase,
    private readonly deleteTime: DeleteProcessTimeUseCase,
  ) {}

  @Get()
  @Roles('PCP')
  async list() {
    const result = await this.listTimes.execute();

    if (result.isLeft()) {
      throw new Error('Falha inesperada ao listar o banco de tempos.');
    }

    return { times: result.value.times.map((time) => ProcessTimePresenter.toHTTP(time)) };
  }

  @Put(':id')
  @Roles('PCP')
  async update(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(processTimeValuesSchema)) body: ProcessTimeBody,
    @CurrentUser() current: UserPayload,
  ) {
    const result = await this.updateTime.execute({
      ...body,
      notes: body.notes ?? null,
      id,
      user_id: current.sub,
    });

    if (result.isLeft()) throw toHttpException(result.value);

    return { time: ProcessTimePresenter.toHTTP(result.value.time) };
  }

  @Delete(':id')
  @Roles('PCP')
  async remove(@Param('id', new ZodValidationPipe(idParamSchema)) id: string) {
    const result = await this.deleteTime.execute(id);

    if (result.isLeft()) throw toHttpException(result.value);

    return { deleted: true };
  }
}
