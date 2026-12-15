import { Module } from '@nestjs/common';
import { UsersRepository } from '../../domain/auth/application/repositories/users-repository.ts';
import { ImportedFilesRepository } from '../../domain/production/application/repositories/imported-files-repository.ts';
import { LotConfirmationsRepository } from '../../domain/production/application/repositories/lot-confirmations-repository.ts';
import { ProcessTimesRepository } from '../../domain/production/application/repositories/process-times-repository.ts';
import { DayNotesRepository } from '../../domain/production/application/repositories/day-notes-repository.ts';
import { LotSchedulesRepository } from '../../domain/production/application/repositories/lot-schedules-repository.ts';
import { MachinesRepository } from '../../domain/production/application/repositories/machines-repository.ts';
import { ProductsRepository } from '../../domain/production/application/repositories/products-repository.ts';
import { ProductionOrdersRepository } from '../../domain/production/application/repositories/production-orders-repository.ts';
import { EnvModule } from '../env/env.module.ts';
import { PrismaService } from './prisma/prisma.service.ts';
import { PrismaImportedFilesRepository } from './prisma/repositories/prisma-imported-files-repository.ts';
import { PrismaLotConfirmationsRepository } from './prisma/repositories/prisma-lot-confirmations-repository.ts';
import { PrismaProcessTimesRepository } from './prisma/repositories/prisma-process-times-repository.ts';
import { PrismaDayNotesRepository } from './prisma/repositories/prisma-day-notes-repository.ts';
import { PrismaLotSchedulesRepository } from './prisma/repositories/prisma-lot-schedules-repository.ts';
import { PrismaMachinesRepository } from './prisma/repositories/prisma-machines-repository.ts';
import { PrismaProductionOrdersRepository } from './prisma/repositories/prisma-production-orders-repository.ts';
import { PrismaProductsRepository } from './prisma/repositories/prisma-products-repository.ts';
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
    {
      provide: ImportedFilesRepository,
      useClass: PrismaImportedFilesRepository,
    },
    {
      provide: LotSchedulesRepository,
      useClass: PrismaLotSchedulesRepository,
    },
    {
      provide: LotConfirmationsRepository,
      useClass: PrismaLotConfirmationsRepository,
    },
    {
      provide: ProcessTimesRepository,
      useClass: PrismaProcessTimesRepository,
    },
    { provide: DayNotesRepository, useClass: PrismaDayNotesRepository },
    { provide: ProductsRepository, useClass: PrismaProductsRepository },
  ],
  exports: [
    PrismaService,
    UsersRepository,
    MachinesRepository,
    ProductionOrdersRepository,
    ImportedFilesRepository,
    LotSchedulesRepository,
    LotConfirmationsRepository,
    ProcessTimesRepository,
    DayNotesRepository,
    ProductsRepository,
  ],
})
export class DatabaseModule {}
