import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const farmsEnvSchema = baseEnvSchema.extend({
  FARMS_PORT: env.int(3003, 1),
  FARMS_DATABASE_URL: z.string().min(1, 'adresse PostgreSQL du service (avec ?schema=farms)'),
  /** Clé partagée avec billing et auth pour les appels de service à service. */
  INTERNAL_API_KEY: z.string().min(16, 'clé de service à service (16 caractères minimum)'),
  OUTBOX_INTERVAL_MS: env.int(1000, 0),
  /** Délai maximal d'un appel vers un autre service. */
  PEER_TIMEOUT_MS: env.int(5000, 100),
});
export type FarmsConfig = z.infer<typeof farmsEnvSchema>;
export const FARMS_CONFIG = Symbol('FARMS_CONFIG');
