import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { AiGatewayModule } from './ai-gateway.module';
import { aiEnvSchema } from './config/ai.config';

async function main(): Promise<void> {
  const config = loadConfig(aiEnvSchema);
  await bootstrapService({
    module: AiGatewayModule.register(config), name: 'ai-gateway', title: 'Élevage Manager : service ai-gateway',
    description: 'Assistant IA en lecture seule (OpenRouter), quota mensuel selon la formule, sans médicament ni dose.',
    port: config.PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
