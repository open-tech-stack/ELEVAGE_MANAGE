import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { NotificationsAppModule } from './notifications.module';
import { notificationsEnvSchema } from './config/notifications.config';

async function main(): Promise<void> {
  const config = loadConfig(notificationsEnvSchema);
  await bootstrapService({
    module: NotificationsAppModule.register(config), name: 'notifications', title: 'Élevage Manager : service notifications',
    description: 'Boîte de réception, annonces d\u2019Open Numeric, préférences et SMS (simulés au départ) déclenchés par les événements des autres services.',
    port: config.PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
