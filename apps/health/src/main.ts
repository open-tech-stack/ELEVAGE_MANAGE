import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { HealthAppModule } from './health.module';
import { healthEnvSchema } from './config/health.config';
import 'dotenv/config';

async function main(): Promise<void> {
  const config = loadConfig(healthEnvSchema);
  await bootstrapService({
    module: HealthAppModule.register(config), name: 'health', title: 'Élevage Manager : service health',
    description: 'Carnet de santé de la ferme : incidents, pertes par lot, soins et délais d\u2019attente saisis par l\u2019éleveur. Aucun conseil de médicament ni de dose.',
    port: config.HEALTH_PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
