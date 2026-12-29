import { StoragePort } from '../../domain/ports/ports';

/** Range tous les fichiers sous un dossier (ex. « elevage-manager/ ») : permet de partager un store avec d'autres applications. */
export class PrefixedStorage extends StoragePort {
  private readonly prefix: string;
  constructor(private readonly inner: StoragePort, prefix: string) {
    super();
    this.prefix = prefix.replace(/^\/+|\/+$/g, '') + '/';
  }
  put(key: string, body: Buffer, contentType: string) { return this.inner.put(this.prefix + key, body, contentType); }
  get(key: string) { return this.inner.get(this.prefix + key); }
  delete(key: string) { return this.inner.delete(this.prefix + key); }
}
