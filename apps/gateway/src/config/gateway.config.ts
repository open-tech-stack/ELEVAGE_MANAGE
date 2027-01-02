import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const gatewayEnvSchema = baseEnvSchema.extend({
  GATEWAY_PORT: env.int(3100, 1),
  UPSTREAM_TIMEOUT_MS: env.int(10_000, 100),
  /** Remplace la table de routes par défaut (JSON). Voir routing/route-table.ts. */
  GATEWAY_ROUTES: z.string().optional(),
  RATE_LIMIT_DRIVER: z.enum(['memory', 'redis']).default('memory'),
  RATE_LIMIT_DEFAULT_PER_MINUTE: env.int(1200, 1),
  TRUST_PROXY_HOPS: env.int(0, 0),
  DOCS_CACHE_SECONDS: env.int(15, 0),
});
export type GatewayConfig = z.infer<typeof gatewayEnvSchema>;
export const GATEWAY_CONFIG = Symbol('GATEWAY_CONFIG');
