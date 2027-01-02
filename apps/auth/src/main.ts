import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { AuthModule } from './auth.module';
import { authEnvSchema } from './config/auth.config';
import 'dotenv/config';


async function main(): Promise<void> {
  const config = loadConfig(authEnvSchema);
  await bootstrapService({
    module: AuthModule.register(config), name: 'auth', title: 'Élevage Manager : service auth',
    description: 'Comptes, connexion par code, sessions, blocage et modération (console Open Numeric).',
    port: config.AUTH_PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
