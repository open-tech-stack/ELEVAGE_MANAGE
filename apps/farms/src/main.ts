import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { FarmsModule } from './farms.module';
import { farmsEnvSchema } from './config/farms.config';
import 'dotenv/config';

async function main(): Promise<void> {
  const config = loadConfig(farmsEnvSchema);
  await bootstrapService({
    module: FarmsModule.register(config), name: 'farms', title: 'Élevage Manager : service farms',
    description: 'Fermes du propriétaire, équipe avec rémunérations, lots d\u2019élevage ; limites et verrou selon l\u2019abonnement.',
    port: config.FARMS_PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
