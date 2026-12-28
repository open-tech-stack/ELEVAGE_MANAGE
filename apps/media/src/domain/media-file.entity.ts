import { MediaEvents, MediaKind, MediaPurpose } from '@elevage/contracts';
import type { DomainFact } from './domain-fact';

export interface MediaFileProps {
  id: string; ownerId: string | null; farmId: string | null; uploadedBy: string; kind: MediaKind; purpose: MediaPurpose; contentType: string; size: number; originalName: string;
  storageKey: string; sha256: string; refType: string | null; refId: string | null; createdAt: Date;
}

export class MediaFile {
  private facts: DomainFact[] = [];
  private constructor(private readonly props: MediaFileProps) {}
  static restore(p: MediaFileProps): MediaFile { return new MediaFile({ ...p }); }
  static create(p: MediaFileProps): MediaFile {
    const f = new MediaFile({ ...p, originalName: MediaFile.cleanName(p.originalName) });
    f.facts.push({ type: MediaEvents.Uploaded, payload: { mediaId: p.id, farmId: p.farmId, ownerId: p.ownerId, kind: p.kind, purpose: p.purpose, size: p.size, refType: p.refType, refId: p.refId }, actorId: p.uploadedBy });
    return f;
  }
  get id() { return this.props.id; }
  get snapshot(): Readonly<MediaFileProps> { return this.props; }
  isPlatformAsset(): boolean { return this.props.farmId === null; }
  markDeleted(by: string): void { this.facts.push({ type: MediaEvents.Deleted, payload: { mediaId: this.id, farmId: this.props.farmId, size: this.props.size }, actorId: by }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  /** Nom d'origine nettoyé : sans chemin ni caractère de contrôle (il se retrouve dans l'en-tête de téléchargement). */
  private static cleanName(n: string): string {
    const base = n.split(/[\\/]/).pop() ?? 'fichier';
    // eslint-disable-next-line no-control-regex
    return base.replace(/[\u0000-\u001f"\\]/g, '').trim().slice(0, 120) || 'fichier';
  }
}
