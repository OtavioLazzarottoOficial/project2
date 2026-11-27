import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import type { InvalidMachineError } from '../../enterprise/errors/invalid-machine-error.ts';
import { Machine } from '../../enterprise/machine.ts';
import { MachineNameAlreadyInUseError } from '../errors/machine-name-already-in-use-error.ts';
import { MachineNotFoundError } from '../errors/machine-not-found-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';

export interface RenameMachineUseCaseRequest {
  machine_id: string;
  name: string;
}

export type RenameMachineUseCaseResponse = Either<
  MachineNotFoundError | InvalidMachineError | MachineNameAlreadyInUseError,
  { machine: Machine }
>;

@Injectable()
export class RenameMachineUseCase {
  constructor(private readonly machinesRepository: MachinesRepository) {}

  async execute(
    request: RenameMachineUseCaseRequest,
  ): Promise<RenameMachineUseCaseResponse> {
    const machine = await this.machinesRepository.findById(request.machine_id);

    if (!machine) {
      return left(new MachineNotFoundError());
    }

    const sameName = await this.machinesRepository.findByName(
      Machine.normalizeName(request.name),
    );

    if (sameName && !sameName.equals(machine)) {
      return left(new MachineNameAlreadyInUseError());
    }

    const renameResult = machine.rename(request.name);

    if (renameResult.isLeft()) {
      return left(renameResult.value);
    }

    await this.machinesRepository.save(machine);

    return right({ machine });
  }
}
