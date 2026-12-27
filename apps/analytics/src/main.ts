import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { AnalyticsAppModule } from './analytics.module';
import { analyticsEnvSchema } from './config/analytics.config';

async function main(): Promise<void> {
  const config = loadConfig(analyticsEnvSchema);
  await bootstrapService({
    module: AnalyticsAppModule.register(config), name: 'analytics', title: 'Élevage Manager : service statistiques',
    description: 'Journal d\u2019audit, usage de la plateforme et progression des fermes, construits à partir des événements des autres services.',
    port: config.PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
