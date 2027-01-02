import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const authEnvSchema = baseEnvSchema.extend({
  /** Clé de service à service pour /internal (création de comptes demandée par farms). */
  INTERNAL_API_KEY: z.string().min(16).optional(),
  AUTH_PORT: env.int(3001, 1),
  AUTH_DATABASE_URL: z.string().min(1, "adresse PostgreSQL du service (avec ?schema=auth)"),
  JWT_PRIVATE_KEY: z.string().min(1, 'clé privée RS256 (PEM, base64) requise'),
  JWT_ISSUER: z.string().default('elevage-auth'),
  ACCESS_TTL_SECONDS: env.int(900, 60),
  REFRESH_TTL_DAYS: env.int(30, 1),
  LOGIN_MAX_ATTEMPTS: env.int(5, 1),
  LOGIN_LOCK_MINUTES: env.int(15, 1),
  CODE_LENGTH: env.int(6, 4),
  DEFAULT_COUNTRY_CODE: z.string().regex(/^\d{1,3}$/).default('226'),
  PHONE_NATIONAL_LENGTH: env.int(8, 6),
  /** Premier compte Open Numeric : créé au démarrage s'il n'existe pas. */
  BOOTSTRAP_ADMIN_NAME: z.string().default('Open Numeric'),
  BOOTSTRAP_ADMIN_PHONE: z.string().optional(),
  BOOTSTRAP_ADMIN_CODE: z.string().optional(),
  /** Comptes de démonstration du frontend (interdit en production). */
  SEED_DEMO: env.bool(false),
  CODE_DELIVERY_DRIVER: z.enum(['simulated']).default('simulated'),
  OUTBOX_INTERVAL_MS: env.int(1000, 0),
});
export type AuthConfig = z.infer<typeof authEnvSchema>;
export const AUTH_CONFIG = Symbol('AUTH_CONFIG');
