import { Readable } from 'node:stream';
import { del, get, put } from '@vercel/blob';
import { StoragePort } from '../../domain/ports/ports';

/** Vercel Blob (store privé : les fichiers ne sont lisibles qu'avec le jeton du store, donc seulement via ce service). */
export class VercelBlobStorage extends StoragePort {
  constructor(private readonly token: string) { super(); }
  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await put(key, body, { access: 'private', contentType, token: this.token, addRandomSuffix: false, allowOverwrite: false });
  }
  async get(key: string) {
    const r = await get(key, { access: 'private', token: this.token });
    if (!r || r.statusCode !== 200) return null;
    return { stream: Readable.fromWeb(r.stream as never), size: r.blob.size };
  }
  async delete(key: string): Promise<void> { await del(key, { token: this.token }); }
}
