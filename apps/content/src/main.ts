import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { ContentAppModule } from './content.module';
import { contentEnvSchema } from './config/content.config';

async function main(): Promise<void> {
  const config = loadConfig(contentEnvSchema);
  await bootstrapService({
    module: ContentAppModule.register(config), name: 'content', title: 'Élevage Manager : service content',
    description: 'Guides d\u2019élevage : catalogue, vérification (vétérinaire ou norme) et recommandation selon les espèces et l\u2019âge des lots de la ferme.',
    port: config.PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
