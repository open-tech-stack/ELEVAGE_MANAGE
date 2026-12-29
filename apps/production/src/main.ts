import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { ProductionAppModule } from './production.module';
import { productionEnvSchema } from './config/production.config';

async function main(): Promise<void> {
  const config = loadConfig(productionEnvSchema);
  await bootstrapService({
    module: ProductionAppModule.register(config), name: 'production', title: 'Élevage Manager : service production',
    description: 'Journal des lots (distribution, pesées, eau, ajouts et pertes), stock d\u2019intrants avec prévision de rupture, protocoles par espèce qui génèrent les tâches du lot. Aucune vente ni achat dans la plateforme.',
    port: config.PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
