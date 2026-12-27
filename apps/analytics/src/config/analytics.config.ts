import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const analyticsEnvSchema = baseEnvSchema.extend({
  PORT: env.int(3010, 1),
  ANALYTICS_DATABASE_URL: z.string().min(1, 'adresse PostgreSQL du service (avec ?schema=analytics)'),
  INTERNAL_API_KEY: z.string().min(16, 'clé de service à service (16 caractères minimum)'),
  PEER_TIMEOUT_MS: env.int(5000, 100),
});
export type AnalyticsConfig = z.infer<typeof analyticsEnvSchema>;
export const ANALYTICS_CONFIG = Symbol('ANALYTICS_CONFIG');
