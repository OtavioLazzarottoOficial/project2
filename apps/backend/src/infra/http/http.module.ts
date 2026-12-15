import { Module } from '@nestjs/common';
import { AuthenticateUserUseCase } from '../../domain/auth/application/usecases/authenticate-user-usecase.ts';
import { CreateUserUseCase } from '../../domain/auth/application/usecases/create-user-usecase.ts';
import { FetchProfileUseCase } from '../../domain/auth/application/usecases/fetch-profile-usecase.ts';
import { ListUsersUseCase } from '../../domain/auth/application/usecases/list-users-usecase.ts';
import { UpdateUserUseCase } from '../../domain/auth/application/usecases/update-user-usecase.ts';
import { CreateMachineUseCase } from '../../domain/production/application/usecases/create-machine-usecase.ts';
import { DeleteImportedFileUseCase } from '../../domain/production/application/usecases/delete-imported-file-usecase.ts';
import { FetchMachineQueueUseCase } from '../../domain/production/application/usecases/fetch-machine-queue-usecase.ts';
import { FetchProductionDashboardUseCase } from '../../domain/production/application/usecases/fetch-production-dashboard-usecase.ts';
import { FetchSequencingMapUseCase } from '../../domain/production/application/usecases/fetch-sequencing-map-usecase.ts';
import { FillProductQuantitiesUseCase } from '../../domain/production/application/usecases/fill-product-quantities-usecase.ts';
import { ImportLotSchedulesUseCase } from '../../domain/production/application/usecases/import-lot-schedules-usecase.ts';
import { CompleteProductCatalogUseCase } from '../../domain/production/application/usecases/complete-product-catalog-usecase.ts';
import { ImportProductionOrdersUseCase } from '../../domain/production/application/usecases/import-production-orders-usecase.ts';
import { ListImportedFilesUseCase } from '../../domain/production/application/usecases/list-imported-files-usecase.ts';
import { ListLotSchedulesUseCase } from '../../domain/production/application/usecases/list-lot-schedules-usecase.ts';
import { ListMachinesUseCase } from '../../domain/production/application/usecases/list-machines-usecase.ts';
import { MoveProductionOrderUseCase } from '../../domain/production/application/usecases/move-production-order-usecase.ts';
import {
  DeleteProcessTimeUseCase,
  ListProcessTimesUseCase,
  UpdateProcessTimeUseCase,
} from '../../domain/production/application/usecases/process-times-usecases.ts';
import { UpdateOrderTimesUseCase } from '../../domain/production/application/usecases/update-order-times-usecase.ts';
import {
  CreateProductionOrderUseCase,
  DeleteManualProductionOrderUseCase,
} from '../../domain/production/application/usecases/create-production-order-usecase.ts';
import { ManualSequenceUseCase } from '../../domain/production/application/usecases/manual-sequence-usecase.ts';
import {
  CreateDayNoteUseCase,
  DeleteDayNoteUseCase,
  ListDayNotesUseCase,
  UpdateDayNoteUseCase,
} from '../../domain/production/application/usecases/day-notes-usecases.ts';
import { ConfirmLotUseCase } from '../../domain/production/application/usecases/confirm-lot-usecase.ts';
import { ReorderMachineQueueUseCase } from '../../domain/production/application/usecases/reorder-machine-queue-usecase.ts';
import { PlanProductionOrdersDaysUseCase } from '../../domain/production/application/usecases/plan-production-orders-days-usecase.ts';
import { CorrectProducedQuantityUseCase } from '../../domain/production/application/usecases/correct-produced-quantity-usecase.ts';
import { TransferProductionOrderUseCase } from '../../domain/production/application/usecases/transfer-production-order-usecase.ts';
import { RegisterProductionUseCase } from '../../domain/production/application/usecases/register-production-usecase.ts';
import { RenameMachineUseCase } from '../../domain/production/application/usecases/rename-machine-usecase.ts';
import { SequenceMachineOrdersUseCase } from '../../domain/production/application/usecases/sequence-machine-orders-usecase.ts';
import { CryptographyModule } from '../cryptography/cryptography.module.ts';
import { DatabaseModule } from '../database/database.module.ts';
import { EnvModule } from '../env/env.module.ts';
import { AppController } from './app.controller.ts';
import { ConnectionController } from './connection.controller.ts';
import { DashboardController } from './controllers/dashboard.controller.ts';
import { HealthController } from './controllers/health.controller.ts';
import { ImportedFilesController } from './controllers/imported-files.controller.ts';
import { DayNotesController } from './controllers/day-notes.controller.ts';
import { LotSchedulesController } from './controllers/lot-schedules.controller.ts';
import {
  CreateProductUseCase,
  DeleteProductUseCase,
  GetProductUseCase,
  ListProductsUseCase,
  UpdateProductUseCase,
} from '../../domain/production/application/usecases/products-usecases.ts';
import { CreateProductController } from './controllers/products/create-product.controller.ts';
import { DeleteProductController } from './controllers/products/delete-product.controller.ts';
import { GetProductController } from './controllers/products/get-product.controller.ts';
import { ListProductsController } from './controllers/products/list-products.controller.ts';
import { UpdateProductController } from './controllers/products/update-product.controller.ts';
import { ProcessTimesController } from './controllers/process-times.controller.ts';
import { MachinesController } from './controllers/machines.controller.ts';
import { ProductionOrdersController } from './controllers/production-orders.controller.ts';
import { SessionsController } from './controllers/sessions.controller.ts';
import { UsersController } from './controllers/users.controller.ts';

@Module({
  imports: [DatabaseModule, CryptographyModule, EnvModule],
  controllers: [
    ConnectionController,
    AppController,
    HealthController,
    SessionsController,
    UsersController,
    MachinesController,
    ProductionOrdersController,
    DashboardController,
    ImportedFilesController,
    LotSchedulesController,
    ProcessTimesController,
    ListProductsController,
    GetProductController,
    CreateProductController,
    UpdateProductController,
    DeleteProductController,
    DayNotesController,
  ],
  providers: [
    AuthenticateUserUseCase,
    FetchProfileUseCase,
    ListUsersUseCase,
    CreateUserUseCase,
    UpdateUserUseCase,
    ListMachinesUseCase,
    CreateMachineUseCase,
    RenameMachineUseCase,
    FetchMachineQueueUseCase,
    SequenceMachineOrdersUseCase,
    MoveProductionOrderUseCase,
    TransferProductionOrderUseCase,
    CorrectProducedQuantityUseCase,
    PlanProductionOrdersDaysUseCase,
    ReorderMachineQueueUseCase,
    ConfirmLotUseCase,
    ListDayNotesUseCase,
    CreateDayNoteUseCase,
    UpdateDayNoteUseCase,
    DeleteDayNoteUseCase,
    CreateProductionOrderUseCase,
    DeleteManualProductionOrderUseCase,
    ManualSequenceUseCase,
    UpdateOrderTimesUseCase,
    ListProcessTimesUseCase,
    UpdateProcessTimeUseCase,
    DeleteProcessTimeUseCase,
    ListProductsUseCase,
    GetProductUseCase,
    CreateProductUseCase,
    UpdateProductUseCase,
    DeleteProductUseCase,
    RegisterProductionUseCase,
    ImportProductionOrdersUseCase,
    CompleteProductCatalogUseCase,
    FetchSequencingMapUseCase,
    FetchProductionDashboardUseCase,
    ListImportedFilesUseCase,
    DeleteImportedFileUseCase,
    ImportLotSchedulesUseCase,
    FillProductQuantitiesUseCase,
    ListLotSchedulesUseCase,
  ],
})
export class HttpModule {}
