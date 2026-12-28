import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { StoragePort } from '../../domain/ports/ports';

/** Disque local : développement et tests. Ne convient pas à un hébergement sans disque persistant. */
export class LocalStorage extends StoragePort {
  private readonly root: string;
  constructor(dir: string) { super(); this.root = resolve(dir); }
  private path(key: string): string {
    const p = resolve(join(this.root, key));
    if (!p.startsWith(this.root + sep)) throw new Error('Chemin invalide');
    return p;
  }
  async put(key: string, body: Buffer): Promise<void> { const p = this.path(key); await mkdir(dirname(p), { recursive: true }); await writeFile(p, body); }
  async get(key: string) {
    const p = this.path(key);
    try { const s = await stat(p); return { stream: createReadStream(p), size: s.size }; } catch { return null; }
  }
  async delete(key: string): Promise<void> { await rm(this.path(key), { force: true }); }
}
