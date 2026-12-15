import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  HttpCode,
  Inject,
  Logger,
  Param,
  Patch,
  Post,
  Put,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import z from 'zod';
import {
  ImportValidationError,
  type ImportRowError,
} from '../../../domain/production/application/errors/import-validation-error.ts';
import {
  ImportProductionOrdersUseCase,
  type ImportRow,
} from '../../../domain/production/application/usecases/import-production-orders-usecase.ts';
import { MoveProductionOrderUseCase } from '../../../domain/production/application/usecases/move-production-order-usecase.ts';
import { PlanProductionOrdersDaysUseCase } from '../../../domain/production/application/usecases/plan-production-orders-days-usecase.ts';
import {
  CreateProductionOrderUseCase,
  DeleteManualProductionOrderUseCase,
} from '../../../domain/production/application/usecases/create-production-order-usecase.ts';
import { UpdateOrderTimesUseCase } from '../../../domain/production/application/usecases/update-order-times-usecase.ts';
import { CorrectProducedQuantityUseCase } from '../../../domain/production/application/usecases/correct-produced-quantity-usecase.ts';
import { TransferProductionOrderUseCase } from '../../../domain/production/application/usecases/transfer-production-order-usecase.ts';
import { CompleteProductCatalogUseCase } from '../../../domain/production/application/usecases/complete-product-catalog-usecase.ts';
import type { ProductionOrder } from '../../../domain/production/enterprise/production-order.ts';
import { RegisterProductionUseCase } from '../../../domain/production/application/usecases/register-production-usecase.ts';
import { CurrentUser } from '../../auth/current-user-decorator.ts';
import type { UserPayload } from '../../auth/jwt.strategy.ts';
import { Roles } from '../../auth/roles.ts';
import { parseCsv } from '../../csv/parse-csv.ts';
import { EnvService } from '../../env/env.service.ts';
import {
  extractPdfText,
  UnreadablePdfError,
} from '../../pdf/extract-pdf-text.ts';
import { parseSequencingMap } from '../../pdf/parse-sequencing-map.ts';
import { toHttpException } from '../errors/to-http-exception.ts';
import { todayIn } from '../factory-date.ts';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.ts';
import { ProductionOrderPresenter } from '../presenters/production-order-presenter.ts';
import { processTimeValuesSchema } from './process-times.controller.ts';

const importBodySchema = z.object({
  /** Conteúdo do arquivo CSV já decodificado pelo navegador. */
  csv: z.string().min(1, 'O arquivo está vazio.'),
  /** Nome do arquivo, para a lista de arquivos importados. */
  file_name: z.string().trim().min(1).max(255).optional(),
});

const positionBodySchema = z.object({ position: z.number().int().min(1) });
const machineBodySchema = z.object({
  machine_id: z.uuid(),
  /** Posição na fila de destino; sem valor vai para o fim. */
  position: z.number().int().min(1).optional(),
});
const entryBodySchema = z.object({ quantity: z.number().int().positive() });
const plannedDateBodySchema = z.object({
  /** "AAAA-MM-DD"; null volta ao automático (pela entrega). */
  planned_date: z.iso.date().nullable(),
});
const isoDate = z.iso.date();
const createBodySchema = z.object({
  machine_id: z.uuid(),
  number: z.string().trim().min(1).max(40),
  product: z.string().trim().min(1).max(255),
  lot: z.string().trim().min(1).max(40),
  component: z.string().trim().min(1).max(255),
  dimensions: z.string().trim().min(1).max(60),
  gauge: z.string().trim().max(120).nullable().optional(),
  informed_area_m2: z.number().min(0).nullable().optional(),
  schedule_date: isoDate,
  due_date: isoDate,
  required_qty: z.number().int().positive(),
  previous_activity_qty: z.number().int().min(0),
  pieces_per_cycle: z.number().int().min(1),
  setup_seconds: z.number().min(0).max(86_400),
  piece_seconds: z.number().min(0).max(86_400),
});
const timesBodySchema = processTimeValuesSchema.extend({
  apply_to_same_component: z.boolean(),
  save_to_library: z.boolean(),
});
const producedBodySchema = z.object({ produced_qty: z.number().int().min(0) });
const idParamSchema = z.uuid();

/** Um mapa por máquina; os PDFs do ERP têm algumas centenas de kB. */
const MAX_PDF_FILES = 20;
const MAX_PDF_BYTES = 10 * 1024 * 1024;

/** Arquivo do multer em memória (campos usados aqui). */
interface UploadedPdf {
  originalname: string;
  buffer: Buffer;
}

type ImportBody = z.infer<typeof importBodySchema>;
type PositionBody = z.infer<typeof positionBodySchema>;
type MachineBody = z.infer<typeof machineBodySchema>;
type EntryBody = z.infer<typeof entryBodySchema>;
const plannedDatesBodySchema = z.object({
  items: z
    .array(
      z.object({
        order_id: z.uuid(),
        /** "AAAA-MM-DD"; null volta ao automático (pela entrega). */
        planned_date: z.iso.date().nullable(),
        /** true = manda para o card "Para reorganizar". */
        on_hold: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(500),
});

type PlannedDateBody = z.infer<typeof plannedDateBodySchema>;
type PlannedDatesBody = z.infer<typeof plannedDatesBodySchema>;
type CreateBody = z.infer<typeof createBodySchema>;
type TimesBody = z.infer<typeof timesBodySchema>;
type ProducedBody = z.infer<typeof producedBodySchema>;

@Controller('production-orders')
export class ProductionOrdersController {
  private readonly logger = new Logger(ProductionOrdersController.name);

  constructor(
    private readonly importOrders: ImportProductionOrdersUseCase,
    private readonly moveOrder: MoveProductionOrderUseCase,
    private readonly transferOrder: TransferProductionOrderUseCase,
    private readonly correctProduced: CorrectProducedQuantityUseCase,
    private readonly updateTimes: UpdateOrderTimesUseCase,
    private readonly createOrder: CreateProductionOrderUseCase,
    private readonly deleteManualOrder: DeleteManualProductionOrderUseCase,
    private readonly planDay: PlanProductionOrdersDaysUseCase,
    private readonly registerProduction: RegisterProductionUseCase,
    private readonly completeCatalog: CompleteProductCatalogUseCase,
    @Inject(EnvService) private readonly env: EnvService,
  ) {}

  /** OP digitada pelo PCP (sem PDF/CSV); entra no fim da fila da máquina. */
  @Post()
  @Roles('PCP')
  async create(
    @Body(new ZodValidationPipe(createBodySchema)) body: CreateBody,
  ) {
    const result = await this.createOrder.execute({
      ...body,
      gauge: body.gauge || null,
      informed_area_m2: body.informed_area_m2 ?? null,
    });

    if (result.isLeft()) throw toHttpException(result.value);

    return {
      order: ProductionOrderPresenter.toHTTP(
        result.value.order,
        todayIn(this.env.get('FACTORY_TIMEZONE')),
      ),
    };
  }

  /** Exclui uma OP digitada na mão e sem apontamento. */
  @Delete(':id')
  @Roles('PCP')
  async remove(@Param('id', new ZodValidationPipe(idParamSchema)) id: string) {
    const result = await this.deleteManualOrder.execute(id);

    if (result.isLeft()) throw toHttpException(result.value);

    return { deleted: true };
  }

  @Post('import')
  @HttpCode(200)
  @Roles('PCP')
  async import(
    @Body(new ZodValidationPipe(importBodySchema)) body: ImportBody,
  ) {
    const result = await this.importOrders.execute({
      rows: parseCsv(body.csv),
      files: [{ name: body.file_name ?? 'Importação CSV', kind: 'CSV' }],
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    const { created, updated, machines_created, orders } = result.value;
    const catalog = await this.productCatalogFrom(orders);

    return { created, updated, machines_created, catalog };
  }

  /**
   * Completa o cadastro de produtos com as OPs importadas. As OPs já estão
   * gravadas: uma falha aqui não desfaz a importação.
   */
  private async productCatalogFrom(orders: ProductionOrder[]) {
    try {
      const result = await this.completeCatalog.execute({ orders });

      return result.value;
    } catch (error) {
      this.logger.error('Falha ao completar o cadastro de produtos', error);

      return null;
    }
  }

  /**
   * Importa um ou mais "Mapa de Sequenciamento" em PDF do ERP (um por máquina),
   * enviados como multipart no campo `files`. Tudo ou nada (RN-003).
   */
  @Post('import/pdf')
  @HttpCode(200)
  @Roles('PCP')
  @UseInterceptors(
    FilesInterceptor('files', MAX_PDF_FILES, {
      limits: { fileSize: MAX_PDF_BYTES },
      // Navegadores enviam o nome do arquivo em UTF-8 ("Cômoda.pdf").
      defParamCharset: 'utf8',
    }),
  )
  async importPdf(@UploadedFiles() files: UploadedPdf[] | undefined) {
    if (!files || files.length === 0) {
      throw new BadRequestException('Envie ao menos um arquivo PDF.');
    }

    const rows: ImportRow[] = [];
    const errors: ImportRowError[] = [];
    const summaries: Array<{
      name: string;
      machines: string[];
      orders: number;
    }> = [];

    for (const file of files) {
      const fileName = file.originalname;
      const fileError = (message: string) =>
        errors.push({ line: 0, source: fileName, field: 'arquivo', message });

      if (file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
        fileError('O arquivo não é um PDF.');
        continue;
      }

      let pages: string[];

      try {
        pages = await extractPdfText(file.buffer);
      } catch (error) {
        if (!(error instanceof UnreadablePdfError)) {
          throw error;
        }

        fileError(error.message);
        continue;
      }

      const parsed = parseSequencingMap(
        pages,
        fileName,
        rows.length + errors.length + 1,
      );

      if (parsed.rows.length === 0 && parsed.errors.length === 0) {
        fileError(
          'Nenhuma OP encontrada. Envie o Mapa de Sequenciamento exportado do ERP (PDF com texto, não digitalizado).',
        );
        continue;
      }

      const fileIndex = summaries.length;

      rows.push(
        ...parsed.rows.map((row) => ({ ...row, file_index: fileIndex })),
      );
      errors.push(...parsed.errors);
      summaries.push({
        name: fileName,
        // A máquina vem do próprio PDF (linha acima de "Data Entrega").
        machines: [
          ...new Set(
            parsed.rows
              .map((row) => row.values.maquina)
              .filter((name): name is string => Boolean(name)),
          ),
        ],
        orders: parsed.rows.length,
      });
    }

    if (errors.length > 0) {
      throw toHttpException(new ImportValidationError(errors));
    }

    const result = await this.importOrders.execute({
      rows,
      files: summaries.map((summary) => ({ name: summary.name, kind: 'PDF' })),
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    const { created, updated, machines_created, orders } = result.value;
    const catalog = await this.productCatalogFrom(orders);

    return { created, updated, machines_created, files: summaries, catalog };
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

  /** Move a OP para a fila de outra máquina (ajuste manual do PCP). */
  @Patch(':id/machine')
  @Roles('PCP')
  async transfer(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(machineBodySchema)) body: MachineBody,
  ) {
    const result = await this.transferOrder.execute({
      order_id: id,
      machine_id: body.machine_id,
      position: body.position,
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return {
      order: ProductionOrderPresenter.toHTTP(
        result.value.order,
        todayIn(this.env.get('FACTORY_TIMEZONE')),
      ),
    };
  }

  /** Escolhe o dia em que a OP será feita (null = automático, pela entrega). */
  @Patch(':id/planned-date')
  @Roles('PCP')
  async plan(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(plannedDateBodySchema)) body: PlannedDateBody,
  ) {
    const result = await this.planDay.execute({
      items: [{ order_id: id, planned_date: body.planned_date }],
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return {
      order: ProductionOrderPresenter.toHTTP(
        result.value.orders[0],
        todayIn(this.env.get('FACTORY_TIMEZONE')),
      ),
    };
  }

  /** Dia de várias OPs de uma vez (ex.: levar os atrasados para a semana). */
  @Patch('planned-dates')
  @Roles('PCP')
  async planMany(
    @Body(new ZodValidationPipe(plannedDatesBodySchema)) body: PlannedDatesBody,
  ) {
    const result = await this.planDay.execute({ items: body.items });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return { planned: result.value.orders.length };
  }

  /** Ajusta setup, ciclo e peças por ciclo da OP (e, opcionalmente, o banco de tempos). */
  @Patch(':id/times')
  @Roles('PCP')
  async times(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(timesBodySchema)) body: TimesBody,
    @CurrentUser() current: UserPayload,
  ) {
    const result = await this.updateTimes.execute({
      ...body,
      notes: body.notes ?? null,
      order_id: id,
      user_id: current.sub,
    });

    if (result.isLeft()) throw toHttpException(result.value);

    return {
      updated: result.value.orders.length,
      saved_to_library: result.value.process_time !== null,
    };
  }

  /** Corrige o realizado para um total (pode diminuir); recalcula saldo e tempo. */
  @Put(':id/produced')
  async correct(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Body(new ZodValidationPipe(producedBodySchema)) body: ProducedBody,
    @CurrentUser() current: UserPayload,
  ) {
    const result = await this.correctProduced.execute({
      order_id: id,
      produced_qty: body.produced_qty,
      requester: {
        user_id: current.sub,
        role: current.role,
        machine_id: current.machine_id,
      },
    });

    if (result.isLeft()) {
      throw toHttpException(result.value);
    }

    return {
      order: ProductionOrderPresenter.toHTTP(
        result.value.order,
        todayIn(this.env.get('FACTORY_TIMEZONE')),
      ),
    };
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
