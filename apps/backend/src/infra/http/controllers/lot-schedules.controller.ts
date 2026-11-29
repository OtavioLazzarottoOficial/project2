import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import z from 'zod';
import { ImportLotSchedulesUseCase } from '../../../domain/production/application/usecases/import-lot-schedules-usecase.ts';
import { ListLotSchedulesUseCase } from '../../../domain/production/application/usecases/list-lot-schedules-usecase.ts';
import { SECTORS } from '../../../domain/production/enterprise/lot-schedule.ts';
import { Roles } from '../../auth/roles.ts';
import { parseLotSchedule } from '../../csv/parse-lot-schedule.ts';
import { EnvService } from '../../env/env.service.ts';
import { toHttpException } from '../errors/to-http-exception.ts';
import { todayIn } from '../factory-date.ts';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.ts';

const importBodySchema = z.object({
  /** CSV exportado da planilha de lotes, já decodificado pelo navegador. */
  csv: z.string().min(1, 'O arquivo está vazio.'),
  /** Linha de produção; sem ela, usa o título da planilha ("Linha dos ..."). */
  line: z.string().trim().max(120).optional(),
  file_name: z.string().trim().max(255).optional(),
});

type ImportBody = z.infer<typeof importBodySchema>;

@Controller('lot-schedules')
export class LotSchedulesController {
  constructor(
    private readonly importSchedules: ImportLotSchedulesUseCase,
    private readonly listSchedules: ListLotSchedulesUseCase,
    @Inject(EnvService) private readonly env: EnvService,
  ) {}

  /** Lotes das planilhas com o prazo de saída de cada setor. */
  @Get()
  @Roles('PCP')
  async list() {
    const result = await this.listSchedules.execute();

    if (result.isLeft()) {
      throw new Error('Falha inesperada ao listar os lotes.');
    }

    return {
      schedules: result.value.schedules.map((schedule) => ({
        id: schedule.id.toString(),
        line: schedule.line,
        lot: schedule.lot,
        product: schedule.product,
        quantity: schedule.quantity,
        sectors: Object.fromEntries(
          SECTORS.map((sector) => [sector, schedule.sector(sector)]),
        ),
        source_line: schedule.source_line,
        imported_at: schedule.imported_at.toISOString(),
      })),
    };
  }

  /** Importa (ou reimporta) a planilha de uma linha, substituindo os lotes dela. */
  @Post('import')
  @HttpCode(200)
  @Roles('PCP')
  async import(
    @Body(new ZodValidationPipe(importBodySchema)) body: ImportBody,
  ) {
    const parsed = parseLotSchedule(
      body.csv,
      todayIn(this.env.get('FACTORY_TIMEZONE')),
    );
    const result = await this.importSchedules.execute({
      line: body.line || parsed.detected_line || '',
      rows: parsed.rows,
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { ...result.value, warnings: parsed.warnings };
  }
}
