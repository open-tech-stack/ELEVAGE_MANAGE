import { Controller, Get, Inject, Optional, SetMetadata, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { HealthCheck, HealthCheckService, HealthIndicatorFunction } from '@nestjs/terminus';

export const HEALTH_INDICATORS = Symbol('HEALTH_INDICATORS');

/** Vivacité (le processus répond) et disponibilité (ses dépendances répondent). */
/** Les sondes d'orchestration n'ont pas de jeton : « isPublic » est la clé lue par JwtAuthGuard (libs/security). */
@SetMetadata('isPublic', true)
@ApiExcludeController()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    @Optional() @Inject(HEALTH_INDICATORS) private readonly indicators: HealthIndicatorFunction[] = [],
  ) {}
  @Get('live') live() { return { status: 'ok' }; }
  @Get('ready') @HealthCheck() ready() { return this.health.check(this.indicators ?? []); }
}
