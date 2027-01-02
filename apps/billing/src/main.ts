import 'reflect-metadata';
import { bootstrapService, loadConfig } from '@elevage/common';
import { BillingModule } from './billing.module';
import { billingEnvSchema } from './config/billing.config';
import 'dotenv/config';

async function main(): Promise<void> {
  const config = loadConfig(billingEnvSchema);
  await bootstrapService({
    module: BillingModule.register(config), name: 'billing', title: 'Élevage Manager : service billing',
    description: 'Formules, abonnement du propriétaire, déclaration et vérification des paiements Orange Money, droits d\u2019accès.',
    port: config.BILLING_PORT, host: config.SERVICE_HOST, swagger: config.SWAGGER_ENABLED, corsOrigins: config.CORS_ORIGINS,
  });
}
void main();
