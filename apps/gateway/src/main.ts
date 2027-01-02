import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { gatewayEnvSchema } from './config/gateway.config';
import { GatewayModule } from './gateway.module';
import 'dotenv/config';

async function main(): Promise<void> {
  const config = loadConfig(gatewayEnvSchema);
  await bootstrapService({
    module: GatewayModule.register(config), name: 'gateway', title: 'Élevage Manager : passerelle',
    description: "Point d'entrée unique : authentification, limitation de débit, routage vers les services. La documentation complète des services est sur /docs.",
    port: config.GATEWAY_PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
    trustProxy: config.TRUST_PROXY_HOPS, swaggerUrl: '/docs-aggregated', excludeFromPrefix: ['health/live', 'health/ready', 'docs-aggregated'],
  });
}
void main();
