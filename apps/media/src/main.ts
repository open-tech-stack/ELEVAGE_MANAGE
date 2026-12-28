import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { MediaModule } from './media.module';
import { mediaEnvSchema } from './config/media.config';

async function main(): Promise<void> {
  const config = loadConfig(mediaEnvSchema);
  await bootstrapService({
    module: MediaModule.register(config), name: 'media', title: 'Élevage Manager : service media',
    description: 'Fichiers de la ferme et de la plateforme : photos, documents, vidéos, sur un stockage d\u2019objets privé (Vercel Blob, S3, disque).',
    port: config.PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
