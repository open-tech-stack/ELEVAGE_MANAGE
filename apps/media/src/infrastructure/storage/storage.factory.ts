import type { MediaConfig } from '../../config/media.config';
import type { StoragePort } from '../../domain/ports/ports';
import { LocalStorage } from './local.storage';
import { S3Storage } from './s3.storage';
import { VercelBlobStorage } from './vercel-blob.storage';

/** Choisit le stockage d'après la configuration (STORAGE_DRIVER) : changer d'hébergeur ne touche pas au code. */
export function createStorage(c: MediaConfig): StoragePort {
  switch (c.STORAGE_DRIVER) {
    case 'vercel-blob': return new VercelBlobStorage(c.BLOB_READ_WRITE_TOKEN!);
    case 's3': return new S3Storage({ endpoint: c.S3_ENDPOINT!, region: c.S3_REGION, bucket: c.S3_BUCKET!, accessKeyId: c.S3_ACCESS_KEY_ID!, secretAccessKey: c.S3_SECRET_ACCESS_KEY!, forcePathStyle: c.S3_FORCE_PATH_STYLE });
    default: return new LocalStorage(c.STORAGE_LOCAL_DIR);
  }
}
