import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const contentEnvSchema = baseEnvSchema.extend({
  PORT: env.int(3008, 1),
  CONTENT_DATABASE_URL: z.string().min(1, 'adresse PostgreSQL du service (avec ?schema=content)'),
  INTERNAL_API_KEY: z.string().min(16, 'clé de service à service (16 caractères minimum)'),
  OUTBOX_INTERVAL_MS: env.int(1000, 0),
  PEER_TIMEOUT_MS: env.int(5000, 100),
});
export type ContentConfig = z.infer<typeof contentEnvSchema>;
export const CONTENT_CONFIG = Symbol('CONTENT_CONFIG');
