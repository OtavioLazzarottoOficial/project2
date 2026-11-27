import { Injectable } from '@nestjs/common';
import { right, type Either } from '../../../../core/either.ts';
import type { Machine } from '../../enterprise/machine.ts';
import { MachinesRepository } from '../repositories/machines-repository.ts';

export type ListMachinesUseCaseResponse = Either<null, { machines: Machine[] }>;

@Injectable()
export class ListMachinesUseCase {
  constructor(private readonly machinesRepository: MachinesRepository) {}

  async execute(): Promise<ListMachinesUseCaseResponse> {
    const machines = await this.machinesRepository.findMany();

    return right({ machines });
  }
}
