import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const notificationsEnvSchema = baseEnvSchema.extend({
  PORT: env.int(3009, 1),
  NOTIFICATIONS_DATABASE_URL: z.string().min(1, 'adresse PostgreSQL du service (avec ?schema=notifications)'),
  INTERNAL_API_KEY: z.string().min(16, 'clé de service à service (16 caractères minimum)'),
  /** « simulated » : les SMS sont enregistrés dans la boîte d'envoi sans être envoyés. D'autres fournisseurs s'ajoutent derrière le même port. */
  SMS_PROVIDER: z.enum(['simulated']).default('simulated'),
  PEER_TIMEOUT_MS: env.int(5000, 100),
});
export type NotificationsConfig = z.infer<typeof notificationsEnvSchema>;
export const NOTIFICATIONS_CONFIG = Symbol('NOTIFICATIONS_CONFIG');
