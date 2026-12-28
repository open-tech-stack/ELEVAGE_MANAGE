import { Injectable } from '@nestjs/common';
import type { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import { Clock, IdGenerator, ValidationError } from '@elevage/common';
import { MediaKind, MediaPurpose, type Page, type Principal } from '@elevage/contracts';
import { FileMissingError, FileNotFoundError, FileTooLargeError, MediaNotAllowedError, StorageUnavailableError, TypeNotAllowedError } from '../../domain/errors';
import { sniff } from '../../domain/file-sniffer';
import { MediaFile } from '../../domain/media-file.entity';
import { MediaFilter, MediaRepository, PageRequest, StoragePort } from '../../domain/ports/ports';
import { MediaAccess } from '../services/media-access.service';

export interface Caller { principal: Principal; bearer: string }
export interface MediaView {
  id: string; farmId: string | null; kind: string; purpose: string; contentType: string; size: number; name: string; refType: string | null; refId: string | null;
  uploadedBy: string; createdAt: string; contentUrl: string;
}
export interface Limits { image: number; document: number; video: number }

const view = (f: MediaFile): MediaView => {
  const s = f.snapshot;
  return { id: s.id, farmId: s.farmId, kind: s.kind, purpose: s.purpose, contentType: s.contentType, size: s.size, name: s.originalName, refType: s.refType, refId: s.refId, uploadedBy: s.uploadedBy, createdAt: s.createdAt.toISOString(), contentUrl: `/api/v1/media/${s.id}/content` };
};

@Injectable()
export class UploadMediaUseCase {
  constructor(private readonly access: MediaAccess, private readonly files: MediaRepository, private readonly storage: StoragePort, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly limits: Limits) {}

  async execute(c: Caller & { file?: { buffer: Buffer; originalname: string }; farmId?: string; purpose?: MediaPurpose; refType?: string; refId?: string }): Promise<MediaView> {
    if (!c.file || c.file.buffer.length === 0) throw new FileMissingError();
    const purpose = c.purpose ?? MediaPurpose.Other;
    const platform = this.access.isPlatformPurpose(purpose);
    let ownerId: string | null = null; let farmId: string | null = null;
    if (platform) {
      if (c.farmId) throw new ValidationError('Un fichier de la plateforme n\u2019est pas rattaché à une ferme');
      this.access.assertCanPublishPlatform(c.principal);
    } else {
      if (!c.farmId) throw new ValidationError('farmId est obligatoire pour un fichier de ferme');
      const farm = await this.access.farm(c.farmId, c.bearer);
      await this.access.writable(farm.ownerId);
      if (purpose === MediaPurpose.Document && farm.myRole === 'AGENT') throw new MediaNotAllowedError('Les documents de la ferme sont réservés aux responsables');
      ownerId = farm.ownerId; farmId = farm.farmId;
    }
    const sniffed = sniff(c.file.buffer, c.file.originalname);
    if (!sniffed) throw new TypeNotAllowedError();
    const maxMb = sniffed.kind === MediaKind.Image ? this.limits.image : sniffed.kind === MediaKind.Video ? this.limits.video : this.limits.document;
    if (c.file.buffer.length > maxMb * 1024 * 1024) throw new FileTooLargeError(maxMb);
    const id = this.ids.next(); const now = this.clock.now();
    const key = `${farmId ?? 'plateforme'}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${id}.${sniffed.ext}`;
    try { await this.storage.put(key, c.file.buffer, sniffed.contentType); } catch { throw new StorageUnavailableError(); }
    const file = MediaFile.create({
      id, ownerId, farmId, uploadedBy: c.principal.userId, kind: sniffed.kind, purpose, contentType: sniffed.contentType, size: c.file.buffer.length, originalName: c.file.originalname,
      storageKey: key, sha256: createHash('sha256').update(c.file.buffer).digest('hex'), refType: c.refType?.toUpperCase() ?? null, refId: c.refId ?? null, createdAt: now,
    });
    try { await this.files.save(file); } catch (e) { await this.storage.delete(key).catch(() => undefined); throw e; }
    return view(file);
  }
}

@Injectable()
export class GetMediaUseCase {
  constructor(private readonly access: MediaAccess) {}
  async execute(c: Caller & { id: string }): Promise<MediaView> { return view((await this.access.visible(c.id, c.principal, c.bearer)).file); }
}

@Injectable()
export class DownloadMediaUseCase {
  constructor(private readonly access: MediaAccess, private readonly storage: StoragePort) {}
  async execute(c: Caller & { id: string }): Promise<{ stream: Readable; size?: number; contentType: string; name: string }> {
    const { file } = await this.access.visible(c.id, c.principal, c.bearer);
    let obj; try { obj = await this.storage.get(file.snapshot.storageKey); } catch { throw new StorageUnavailableError(); }
    if (!obj) throw new FileNotFoundError();
    return { ...obj, contentType: file.snapshot.contentType, name: file.snapshot.originalName };
  }
}

export interface ListQuery { farmId?: string; refType?: string; refId?: string; purpose?: string; kind?: string }

/** Fichiers d'une ferme, ou fichiers de la plateforme (guides, partenaires) quand `farmId` est absent. */
@Injectable()
export class ListMediaUseCase {
  constructor(private readonly access: MediaAccess, private readonly files: MediaRepository) {}
  async execute(c: Caller & { query: ListQuery; page: PageRequest }): Promise<Page<MediaView>> {
    const filter: MediaFilter = { ...c.query, refType: c.query.refType?.toUpperCase() };
    if (c.query.farmId) {
      const farm = await this.access.farm(c.query.farmId, c.bearer);
      if (farm.myRole === 'AGENT' && !(c.query.refType && c.query.refId)) filter.uploadedBy = c.principal.userId; // l'agent ne parcourt pas toute la ferme
    } else if (!c.query.purpose || !this.access.isPlatformPurpose(c.query.purpose)) throw new ValidationError('Indiquez farmId, ou un usage de la plateforme (GUIDE, PARTNER, ANNOUNCEMENT)');
    const r = await this.files.search(filter, c.page);
    return { items: r.items.map(view), meta: r.meta };
  }
}

@Injectable()
export class DeleteMediaUseCase {
  constructor(private readonly access: MediaAccess, private readonly files: MediaRepository, private readonly storage: StoragePort) {}
  async execute(c: Caller & { id: string }): Promise<void> {
    const { file, farm } = await this.access.visible(c.id, c.principal, c.bearer);
    if (!this.access.canDelete(file, farm, c.principal)) throw new MediaNotAllowedError();
    if (farm) await this.access.writable(farm.ownerId);
    file.markDeleted(c.principal.userId);
    await this.files.delete(file);
    await this.storage.delete(file.snapshot.storageKey).catch(() => undefined); // un fichier orphelin ne bloque pas l'utilisateur
  }
}
