import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { InvalidProductionOrderError } from '../../enterprise/errors/invalid-production-order-error.ts';
import type { CalendarDate } from '../../enterprise/object-values/calendar-date.ts';
import { DimensionsObjectValue } from '../../enterprise/object-values/dimensions-object-value.ts';
import { ProductionOrder } from '../../enterprise/production-order.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { NotAllowedError } from '../errors/not-allowed-error.ts';
import { ProductionOrderNotFoundError } from '../errors/production-order-not-found-error.ts';
import { OrderNumberAlreadyInUseError } from '../errors/order-number-already-in-use-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';

export interface CreateProductionOrderUseCaseRequest {
  machine_id: string;
  number: string;
  product: string;
  lot: string;
  component: string;
  /** Texto como no ERP: "420 x 60 x 19 mm". */
  dimensions: string;
  gauge: string | null;
  informed_area_m2: number | null;
  schedule_date: CalendarDate;
  due_date: CalendarDate;
  required_qty: number;
  previous_activity_qty: number;
  pieces_per_cycle: number;
  setup_seconds: number;
  piece_seconds: number;
}

export type CreateProductionOrderUseCaseResponse = Either<
  | MachineNotFoundError
  | OrderNumberAlreadyInUseError
  | InvalidProductionOrderError,
  { order: ProductionOrder }
>;

/**
 * OP digitada pelo PCP, sem importar PDF/CSV. Entra no fim da fila da
 * máquina. Se o PDF trouxer a mesma OP depois, ela é atualizada.
 */
@Injectable()
export class CreateProductionOrderUseCase {
  constructor(
    private readonly machinesRepository: MachinesRepository,
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    request: CreateProductionOrderUseCaseRequest,
  ): Promise<CreateProductionOrderUseCaseResponse> {
    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) return left(new MachineNotFoundError());

    const number = request.number.trim();
    const [existing] = await this.productionOrdersRepository.findManyByNumbers([
      number,
    ]);

    if (existing) return left(new OrderNumberAlreadyInUseError(number));

    const dimensions = DimensionsObjectValue.parse(request.dimensions.trim());

    if (dimensions.isLeft()) {
      return left(
        new InvalidProductionOrderError('dimensions', dimensions.value.message),
      );
    }

    const result = ProductionOrder.create({
      machine_id: machine.id,
      number,
      product: request.product,
      lot: request.lot,
      component: request.component,
      dimensions: dimensions.value,
      gauge: request.gauge,
      informed_area_m2: request.informed_area_m2,
      schedule_date: request.schedule_date,
      due_date: request.due_date,
      required_qty: request.required_qty,
      previous_activity_qty: request.previous_activity_qty,
      pieces_per_cycle: request.pieces_per_cycle,
      setup_seconds: request.setup_seconds,
      piece_seconds: request.piece_seconds,
    });

    if (result.isLeft()) return left(result.value);

    const order = result.value;
    const pending = await this.productionOrdersRepository.findPendingByMachine(
      machine.id.toString(),
    );

    order.placeAt(
      pending.reduce((max, item) => Math.max(max, item.sequence), 0) + 1,
    );

    await this.productionOrdersRepository.save(order);

    return right({ order });
  }
}

/** Exclui uma OP digitada na mão (as importadas saem excluindo o arquivo). */
@Injectable()
export class DeleteManualProductionOrderUseCase {
  constructor(
    private readonly productionOrdersRepository: ProductionOrdersRepository,
  ) {}

  async execute(
    order_id: string,
  ): Promise<Either<ProductionOrderNotFoundError | NotAllowedError, null>> {
    const order = await this.productionOrdersRepository.findById(order_id);

    if (!order) return left(new ProductionOrderNotFoundError());

    if (order.imported_file_id !== null || order.produced_qty > 0) {
      return left(new NotAllowedError());
    }

    await this.productionOrdersRepository.deleteMany([order.id.toString()]);

    return right(null);
  }
}
