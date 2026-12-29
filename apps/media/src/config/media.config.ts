import { z } from 'zod';
import { baseEnvSchema, env } from '@elevage/common';

export const mediaEnvSchema = baseEnvSchema.extend({
  PORT: env.int(3011, 1),
  MEDIA_DATABASE_URL: z.string().min(1, 'adresse PostgreSQL du service (avec ?schema=media)'),
  INTERNAL_API_KEY: z.string().min(16, 'clé de service à service (16 caractères minimum)'),
  OUTBOX_INTERVAL_MS: env.int(1000, 0),
  PEER_TIMEOUT_MS: env.int(5000, 100),
  /** Où sont rangés les fichiers : vercel-blob, s3 (Prisma, Cloudflare R2, AWS…) ou local (disque, pour le développement). */
  STORAGE_DRIVER: z.enum(['local', 'vercel-blob', 's3']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./.storage'),
  /** Vercel Blob : jeton du store (BLOB_READ_WRITE_TOKEN). Le store doit être privé. */
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  /** Mode du store Blob : private (recommandé) ou public (store existant partagé). */
  BLOB_ACCESS: z.enum(['private', 'public']).default('private'),
  /** Dossier racine dans le store (ex. elevage-manager) : permet de partager un store avec d'autres applications. */
  STORAGE_PREFIX: z.string().regex(/^[a-z0-9][a-z0-9/_-]*$/i).optional(),
  /** S3 compatible : par exemple l'object store de Prisma. */
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: env.bool(true),
  /** Tailles maximales en Mo. */
  MAX_IMAGE_MB: env.int(10, 1),
  MAX_DOCUMENT_MB: env.int(20, 1),
  MAX_VIDEO_MB: env.int(60, 1),
}).superRefine((c, ctx) => {
  if (c.STORAGE_DRIVER === 'vercel-blob' && !c.BLOB_READ_WRITE_TOKEN) ctx.addIssue({ code: 'custom', path: ['BLOB_READ_WRITE_TOKEN'], message: 'requis avec STORAGE_DRIVER=vercel-blob' });
  if (c.STORAGE_DRIVER === 's3') for (const k of ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const) if (!c[k]) ctx.addIssue({ code: 'custom', path: [k], message: 'requis avec STORAGE_DRIVER=s3' });
});
export type MediaConfig = z.infer<typeof mediaEnvSchema>;
export const MEDIA_CONFIG = Symbol('MEDIA_CONFIG');
