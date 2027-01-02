import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const aiEnvSchema = baseEnvSchema.extend({
  AI_GATEWAY_PORT: env.int(3004, 1),
  AI_DATABASE_URL: z.string().min(1, 'adresse PostgreSQL du service (avec ?schema=ai)'),
  INTERNAL_API_KEY: z.string().min(16, 'clé de service à service (16 caractères minimum)'),
  PEER_TIMEOUT_MS: env.int(5000, 100),
  /** Clé OpenRouter. Absente : le service démarre, mais l'assistant répond « non configuré ». */
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_BASE_URL: z.string().url().default('https://openrouter.ai/api/v1'),
  /** Modèles essayés dans l'ordre, séparés par des virgules. « openrouter/free » laisse OpenRouter choisir un modèle gratuit disponible. */
  AI_MODELS: z.string().default('openrouter/free').transform((s) => s.split(',').map((m) => m.trim()).filter(Boolean)),
  AI_TIMEOUT_MS: env.int(30000, 1000),
  AI_MAX_TOKENS: env.int(600, 50),
  AI_TEMPERATURE: z.coerce.number().min(0).max(1).default(0.3),
  AI_MAX_HISTORY: env.int(10, 0),
  AI_MAX_MESSAGE_CHARS: env.int(1000, 50),
  AI_APP_URL: z.string().default('https://opennumeric.com'),
  AI_APP_NAME: z.string().default('Elevage Manager'),
});
export type AiConfig = z.infer<typeof aiEnvSchema>;
export const AI_CONFIG = Symbol('AI_CONFIG');
