import { Controller, Get, Inject } from '@nestjs/common';
import { FetchProductionDashboardUseCase } from '../../../domain/production/application/usecases/fetch-production-dashboard-usecase.ts';
import { Roles } from '../../auth/roles.ts';
import { EnvService } from '../../env/env.service.ts';
import { capacityToHTTP, factoryCapacity } from '../factory-capacity.ts';
import { dayRangeIn, todayIn } from '../factory-date.ts';
import { DashboardPresenter } from '../presenters/dashboard-presenter.ts';

@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly fetchDashboard: FetchProductionDashboardUseCase,
    @Inject(EnvService) private readonly env: EnvService,
  ) {}

  /** Andamento de cada máquina: fila, semana corrente e apontado hoje. */
  @Get()
  @Roles('PCP')
  async show() {
    const timeZone = this.env.get('FACTORY_TIMEZONE');
    const today = todayIn(timeZone);
    const capacity = capacityToHTTP(factoryCapacity(this.env));
    const result = await this.fetchDashboard.execute({
      reference_date: today,
      today: dayRangeIn(timeZone, today),
      daily_capacity_seconds: capacity.daily_seconds,
    });

    if (result.isLeft()) {
      throw new Error('Falha inesperada ao montar o painel.');
    }

    return { ...DashboardPresenter.toHTTP(result.value), capacity };
  }
}
