import type { Readable } from 'node:stream';
import type { Entitlements, Page } from '@elevage/contracts';
import type { MediaFile } from '../media-file.entity';

export interface PageRequest { page: number; pageSize: number }
export interface MediaFilter { farmId?: string; refType?: string; refId?: string; purpose?: string; kind?: string; uploadedBy?: string }

export abstract class MediaRepository {
  abstract find(id: string): Promise<MediaFile | null>;
  abstract search(filter: MediaFilter, page: PageRequest): Promise<Page<MediaFile>>;
  abstract save(file: MediaFile): Promise<void>;
  abstract delete(file: MediaFile): Promise<void>;
  /** Ferme supprimée : retire les lignes et renvoie les chemins à effacer du stockage. */
  abstract deleteByFarm(farmId: string): Promise<string[]>;
  abstract usedBytes(farmId: string): Promise<number>;
}

/** Stockage d'objets : Vercel Blob, S3 compatible (Prisma, R2, AWS) ou disque. Les fichiers y sont privés ; seul ce service les sert. */
export abstract class StoragePort {
  abstract put(key: string, body: Buffer, contentType: string): Promise<void>;
  abstract get(key: string): Promise<{ stream: Readable; size?: number } | null>;
  abstract delete(key: string): Promise<void>;
}

export type FarmRole = 'OWNER' | 'SUPERVISOR' | 'AGENT';
export interface FarmAccessInfo { farmId: string; ownerId: string; myRole: FarmRole }
export abstract class FarmPort { abstract access(farmId: string, bearer: string): Promise<FarmAccessInfo> }
export abstract class EntitlementsPort { abstract get(ownerId: string): Promise<Entitlements> }
