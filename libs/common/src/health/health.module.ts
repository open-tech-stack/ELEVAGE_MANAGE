import { DynamicModule, Module } from '@nestjs/common';
import { TerminusModule, HealthIndicatorFunction } from '@nestjs/terminus';
import { HealthController, HEALTH_INDICATORS } from './health.controller';

@Module({})
export class HealthModule {
  /** `indicators` : vérifications propres au service (base de données, bus…). */
  static forRoot(indicators: HealthIndicatorFunction[] = []): DynamicModule {
    return { module: HealthModule, imports: [TerminusModule], controllers: [HealthController], providers: [{ provide: HEALTH_INDICATORS, useValue: indicators }] };
  }
}
