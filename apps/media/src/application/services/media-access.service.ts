import { Injectable } from '@nestjs/common';
import { PLATFORM_PURPOSES, PlatformRole, type Principal } from '@elevage/contracts';
import { FileNotFoundError, MediaNotAllowedError, SubscriptionLockedError } from '../../domain/errors';
import type { MediaFile } from '../../domain/media-file.entity';
import { EntitlementsPort, FarmAccessInfo, FarmPort, MediaRepository } from '../../domain/ports/ports';

/** Pièces jointes que tout membre de la ferme voit ; les autres fichiers (documents, factures) restent à leur auteur et aux responsables. */
const SHARED_WITH_TEAM = new Set(['TASK', 'INCIDENT', 'BATCH']);

/** Qui peut envoyer, voir ou supprimer un fichier. */
@Injectable()
export class MediaAccess {
  constructor(private readonly farms: FarmPort, private readonly entitlements: EntitlementsPort, private readonly files: MediaRepository) {}

  farm(farmId: string, bearer: string): Promise<FarmAccessInfo> { return this.farms.access(farmId, bearer); }

  async writable(ownerId: string): Promise<void> {
    const e = await this.entitlements.get(ownerId);
    if (e.locked) throw new SubscriptionLockedError(e.state);
  }

  /** Les fichiers de la plateforme (guides, partenaires, annonces) sont publiés par le contenu ou l'administration. */
  assertCanPublishPlatform(p: Principal): void {
    if (p.platformRole !== PlatformRole.Content && p.platformRole !== PlatformRole.SuperAdmin) throw new MediaNotAllowedError('Réservé à Open Numeric');
  }
  isPlatformPurpose(purpose: string): boolean { return PLATFORM_PURPOSES.includes(purpose); }

  /** Charge un fichier visible par la personne ; sinon il est « introuvable ». */
  async visible(id: string, p: Principal, bearer: string): Promise<{ file: MediaFile; farm: FarmAccessInfo | null }> {
    const file = await this.files.find(id);
    if (!file) throw new FileNotFoundError();
    const s = file.snapshot;
    if (s.farmId === null) return { file, farm: null }; // contenu publié pour tous les comptes connectés
    let farm: FarmAccessInfo;
    try { farm = await this.farms.access(s.farmId, bearer); } catch { throw new FileNotFoundError(); }
    if (farm.myRole === 'AGENT' && s.uploadedBy !== p.userId && !(s.refType && SHARED_WITH_TEAM.has(s.refType))) throw new FileNotFoundError();
    return { file, farm };
  }

  canDelete(file: MediaFile, farm: FarmAccessInfo | null, p: Principal): boolean {
    if (file.snapshot.uploadedBy === p.userId) return true;
    if (farm) return farm.myRole !== 'AGENT';
    return p.platformRole === PlatformRole.Content || p.platformRole === PlatformRole.SuperAdmin;
  }
}
