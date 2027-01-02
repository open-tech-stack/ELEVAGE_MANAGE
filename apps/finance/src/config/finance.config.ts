import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const financeEnvSchema = baseEnvSchema.extend({
  FINANCE_PORT: env.int(3007, 1),
  FINANCE_DATABASE_URL: z.string().min(1, 'adresse PostgreSQL du service (avec ?schema=finance)'),
  INTERNAL_API_KEY: z.string().min(16, 'clé de service à service (16 caractères minimum)'),
  OUTBOX_INTERVAL_MS: env.int(1000, 0),
  PEER_TIMEOUT_MS: env.int(5000, 100),
});
export type FinanceConfig = z.infer<typeof financeEnvSchema>;
export const FINANCE_CONFIG = Symbol('FINANCE_CONFIG');
