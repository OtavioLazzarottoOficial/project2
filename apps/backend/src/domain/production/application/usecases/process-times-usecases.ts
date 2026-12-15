import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import { UniqueEntityID } from '../../../../core/entities/unique-entity-id.ts';
import type { InvalidProcessTimeError } from '../../enterprise/errors/invalid-process-time-error.ts';
import type {
  ProcessTime,
  ProcessTimeSource,
} from '../../enterprise/process-time.ts';
import { ProcessTimeNotFoundError } from '../errors/process-time-not-found-error.ts';
import { ProcessTimesRepository } from '../repositories/process-times-repository.ts';

/** Banco de tempos do PCP, de todas as máquinas. */
@Injectable()
export class ListProcessTimesUseCase {
  constructor(
    private readonly processTimesRepository: ProcessTimesRepository,
  ) {}

  async execute(): Promise<Either<null, { times: ProcessTime[] }>> {
    return right({ times: await this.processTimesRepository.findMany() });
  }
}

export interface UpdateProcessTimeUseCaseRequest {
  id: string;
  setup_seconds: number;
  cycle_seconds: number;
  pieces_per_cycle: number;
  source: ProcessTimeSource;
  notes: string | null;
  user_id: string;
}

/** Corrige um tempo do banco (não altera OPs já sequenciadas). */
@Injectable()
export class UpdateProcessTimeUseCase {
  constructor(
    private readonly processTimesRepository: ProcessTimesRepository,
  ) {}

  async execute(
    request: UpdateProcessTimeUseCaseRequest,
  ): Promise<
    Either<
      ProcessTimeNotFoundError | InvalidProcessTimeError,
      { time: ProcessTime }
    >
  > {
    const time = await this.processTimesRepository.findById(request.id);

    if (!time) return left(new ProcessTimeNotFoundError());

    const result = time.update({
      setup_seconds: request.setup_seconds,
      cycle_seconds: request.cycle_seconds,
      pieces_per_cycle: request.pieces_per_cycle,
      source: request.source,
      notes: request.notes,
      updated_by: new UniqueEntityID(request.user_id),
    });

    if (result.isLeft()) return left(result.value);

    await this.processTimesRepository.save(time);

    return right({ time });
  }
}

/** Exclui um tempo do banco. */
@Injectable()
export class DeleteProcessTimeUseCase {
  constructor(
    private readonly processTimesRepository: ProcessTimesRepository,
  ) {}

  async execute(id: string): Promise<Either<ProcessTimeNotFoundError, null>> {
    const time = await this.processTimesRepository.findById(id);

    if (!time) return left(new ProcessTimeNotFoundError());

    await this.processTimesRepository.delete(id);

    return right(null);
  }
}
