import { Injectable } from '@nestjs/common';
import { left, right, type Either } from '../../../../core/either.ts';
import type { InvalidMachineError } from '../../enterprise/errors/invalid-machine-error.ts';
import { Machine } from '../../enterprise/machine.ts';
import { MachineNameAlreadyInUseError } from '../errors/machine-name-already-in-use-error.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';

export interface CreateMachineUseCaseRequest {
  name: string;
}

export type CreateMachineUseCaseResponse = Either<
  InvalidMachineError | MachineNameAlreadyInUseError,
  { machine: Machine }
>;

@Injectable()
export class CreateMachineUseCase {
  constructor(private readonly machinesRepository: MachinesRepository) {}

  async execute(
    request: CreateMachineUseCaseRequest,
  ): Promise<CreateMachineUseCaseResponse> {
    const machineResult = Machine.create({ name: request.name });

    if (machineResult.isLeft()) {
      return left(machineResult.value);
    }

    const machine = machineResult.value;
    const sameName = await this.machinesRepository.findByName(machine.name);

    if (sameName) {
      return left(new MachineNameAlreadyInUseError());
    }

    await this.machinesRepository.create(machine);

    return right({ machine });
  }
}
