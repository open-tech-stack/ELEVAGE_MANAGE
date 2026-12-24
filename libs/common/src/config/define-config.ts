import { z, ZodType } from 'zod';

/**
 * Configuration typée et validée au démarrage : un service qui démarre avec une mauvaise
 * configuration échoue tout de suite, avec la liste des variables en cause.
 */
export function loadConfig<T extends ZodType>(schema: T, env: NodeJS.ProcessEnv = process.env): z.infer<T> {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuration invalide :\n${lines}`);
  }
  return parsed.data;
}

const bool = z.union([z.boolean(), z.string()]).transform((v) => v === true || v === 'true' || v === '1');
export const env = {
  bool: (def: boolean) => bool.optional().transform((v) => (v === undefined ? def : v)),
  int: (def: number, min = 0) => z.coerce.number().int().min(min).default(def),
  str: (def?: string) => (def === undefined ? z.string().min(1) : z.string().default(def)),
};

/** Variables communes à tous les services. */
export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SERVICE_HOST: z.string().default('0.0.0.0'),
  /** Adresse annoncée aux autres services (découverte). */
  SERVICE_PUBLIC_URL: z.string().url().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SWAGGER_ENABLED: env.bool(true),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  DISCOVERY_DRIVER: z.enum(['static', 'memory', 'consul']).default('static'),
  CONSUL_URL: z.string().url().default('http://localhost:8500'),
  EVENT_BUS_DRIVER: z.enum(['memory', 'redis']).default('memory'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_PUBLIC_KEY: z.string().min(1, 'clé publique RS256 (PEM, base64) requise'),
});
export type BaseEnv = z.infer<typeof baseEnvSchema>;
