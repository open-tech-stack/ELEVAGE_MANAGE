import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const healthEnvSchema = baseEnvSchema.extend({
  HEALTH_PORT: env.int(3006, 1),
  HEALTH_DATABASE_URL: z.string().min(1, 'adresse PostgreSQL du service (avec ?schema=health)'),
  INTERNAL_API_KEY: z.string().min(16, 'clé de service à service (16 caractères minimum)'),
  OUTBOX_INTERVAL_MS: env.int(1000, 0),
  PEER_TIMEOUT_MS: env.int(5000, 100),
});
export type HealthConfig = z.infer<typeof healthEnvSchema>;
export const HEALTH_CONFIG = Symbol('HEALTH_CONFIG');
