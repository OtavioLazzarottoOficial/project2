import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import type { InvalidProcessTimeError } from '../../enterprise/errors/invalid-process-time-error.ts';
import type { InvalidProductionOrderError } from '../../enterprise/errors/invalid-production-order-error.ts';
import {
  ProcessTime,
  validateProcessTimes,
  type ProcessTimeSource,
} from '../../enterprise/process-time.ts';
import type { ProductionOrder } from '../../enterprise/production-order.ts';
import { ProductionOrderNotFoundError } from '../errors/production-order-not-found-error.ts';
import { ProcessTimesRepository } from '../repositories/process-times-repository.ts';
import { ProductionOrdersRepository } from '../repositories/production-orders-repository.ts';

export interface UpdateOrderTimesUseCaseRequest {
  order_id: string;
  setup_seconds: number;
  cycle_seconds: number;
  pieces_per_cycle: number;
  /** Aplica também às outras OPs pendentes do mesmo componente na máquina. */
  apply_to_same_component: boolean;
  /** Grava (ou atualiza) o tempo no banco de tempos da máquina. */
  save_to_library: boolean;
  source: ProcessTimeSource;
  notes: string | null;
  user_id: string;
}

export type UpdateOrderTimesUseCaseResponse = Either<
  | ProductionOrderNotFoundError
  | InvalidProcessTimeError
  | InvalidProductionOrderError,
  { orders: ProductionOrder[]; process_time: ProcessTime | null }
>;

/**
 * PCP ajusta setup, ciclo e peças por ciclo da OP (ex.: cronometrados). O
 * sequenciamento recalcula com o novo tempo por peça (ciclo ÷ peças).
 */
@Injectable()
export class UpdateOrderTimesUseCase {
  constructor(
    private readonly productionOrdersRepository: ProductionOrdersRepository,
    private readonly processTimesRepository: ProcessTimesRepository,
  ) {}

  async execute(
    request: UpdateOrderTimesUseCaseRequest,
  ): Promise<UpdateOrderTimesUseCaseResponse> {
    const values = {
      setup_seconds: request.setup_seconds,
      cycle_seconds: request.cycle_seconds,
      pieces_per_cycle: request.pieces_per_cycle,
    };
    const validation = validateProcessTimes(values);

    if (validation.isLeft()) return left(validation.value);

    const order = await this.productionOrdersRepository.findById(
      request.order_id,
    );

    if (!order) return left(new ProductionOrderNotFoundError());

    const targets = [order];

    if (request.apply_to_same_component) {
      const pending =
        await this.productionOrdersRepository.findPendingByMachine(
          order.machine_id.toString(),
        );

      targets.push(
        ...pending.filter(
          (item) =>
            !item.equals(order) && item.component_code === order.component_code,
        ),
      );
    }

    const times = {
      setup_seconds: values.setup_seconds,
      piece_seconds: values.cycle_seconds / values.pieces_per_cycle,
      pieces_per_cycle: values.pieces_per_cycle,
    };

    for (const target of targets) {
      const result = target.updateTimes(times);

      if (result.isLeft()) return left(result.value);
    }

    await this.productionOrdersRepository.saveMany(targets);

    let processTime: ProcessTime | null = null;

    if (request.save_to_library) {
      const user = new UniqueEntityID(request.user_id);
      const existing = await this.processTimesRepository.findByKey(
        order.machine_id.toString(),
        order.component_code,
      );

      if (existing) {
        const updated = existing.update({
          ...values,
          source: request.source,
          notes: request.notes,
          updated_by: user,
        });

        if (updated.isLeft()) return left(updated.value);

        processTime = existing;
      } else {
        const created = ProcessTime.create({
          ...values,
          machine_id: order.machine_id,
          component_code: order.component_code,
          component: order.component,
          source: request.source,
          notes: request.notes,
          updated_by: user,
        });

        if (created.isLeft()) return left(created.value);

        processTime = created.value;
      }

      await this.processTimesRepository.save(processTime);
    }

    return right({ orders: targets, process_time: processTime });
  }
}
