import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { FinanceAppModule } from './finance.module';
import { financeEnvSchema } from './config/finance.config';
import 'dotenv/config';

async function main(): Promise<void> {
  const config = loadConfig(financeEnvSchema);
  await bootstrapService({
    module: FinanceAppModule.register(config), name: 'finance', title: 'Élevage Manager : service finance',
    description: 'Finances de la ferme, visibles du propriétaire seulement : dépenses, ventes, paie et bilan par lot. Montants en francs CFA.',
    port: config.FINANCE_PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
