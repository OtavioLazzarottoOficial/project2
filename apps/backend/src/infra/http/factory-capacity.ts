import { type Capacity, dailyCapacitySeconds } from '@repo/shared/plan';
import type { EnvService } from '../env/env.service.ts';

/** Capacidade diária da fábrica (FACTORY_DAILY_HOURS × FACTORY_EFFICIENCY_PERCENT). */
export function factoryCapacity(env: EnvService): Capacity {
  // O ConfigService tipa como string os valores convertidos pelo z.coerce.
  return {
    daily_hours: Number(env.get('FACTORY_DAILY_HOURS')),
    efficiency: Number(env.get('FACTORY_EFFICIENCY_PERCENT')) / 100,
  };
}

export function capacityToHTTP(capacity: Capacity) {
  return { ...capacity, daily_seconds: dailyCapacitySeconds(capacity) };
}
