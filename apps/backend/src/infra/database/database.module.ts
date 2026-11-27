import { Module } from '@nestjs/common';
import { UsersRepository } from '../../domain/auth/application/repositories/users-repository.ts';
import { MachinesRepository } from '../../domain/production/application/repositories/machines-repository.ts';
import { ProductionOrdersRepository } from '../../domain/production/application/repositories/production-orders-repository.ts';
import { EnvModule } from '../env/env.module.ts';
import { PrismaService } from './prisma/prisma.service.ts';
import { PrismaMachinesRepository } from './prisma/repositories/prisma-machines-repository.ts';
import { PrismaProductionOrdersRepository } from './prisma/repositories/prisma-production-orders-repository.ts';
import { PrismaUsersRepository } from './prisma/repositories/prisma-users-repository.ts';

@Module({
  imports: [EnvModule],
  providers: [
    PrismaService,
    { provide: UsersRepository, useClass: PrismaUsersRepository },
    { provide: MachinesRepository, useClass: PrismaMachinesRepository },
    {
      provide: ProductionOrdersRepository,
      useClass: PrismaProductionOrdersRepository,
    },
  ],
  exports: [
    PrismaService,
    UsersRepository,
    MachinesRepository,
    ProductionOrdersRepository,
  ],
})
export class DatabaseModule {}
