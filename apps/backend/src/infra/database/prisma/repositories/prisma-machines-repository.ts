import { Inject, Injectable } from '@nestjs/common';
import { MachinesRepository } from '../../../../domain/production/application/repositories/machines-repository.ts';
import type { Machine } from '../../../../domain/production/enterprise/machine.ts';
import { PrismaMachineMapper } from '../mappers/prisma-machine-mapper.ts';
import { PrismaService } from '../prisma.service.ts';

@Injectable()
export class PrismaMachinesRepository implements MachinesRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Machine | null> {
    const raw = await this.prisma.machine.findUnique({ where: { id } });

    return raw ? PrismaMachineMapper.toDomain(raw) : null;
  }

  async findByName(name: string): Promise<Machine | null> {
    const raw = await this.prisma.machine.findFirst({
      where: { name: { equals: name.trim(), mode: 'insensitive' } },
    });

    return raw ? PrismaMachineMapper.toDomain(raw) : null;
  }

  async findMany(): Promise<Machine[]> {
    const raws = await this.prisma.machine.findMany({
      orderBy: { name: 'asc' },
    });

    return raws.map((raw) => PrismaMachineMapper.toDomain(raw));
  }

  async create(machine: Machine): Promise<void> {
    await this.prisma.machine.create({
      data: PrismaMachineMapper.toPrisma(machine),
    });
  }

  async save(machine: Machine): Promise<void> {
    const { id, ...data } = PrismaMachineMapper.toPrisma(machine);

    await this.prisma.machine.update({ where: { id }, data });
  }
}
