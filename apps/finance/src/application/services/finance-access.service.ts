import { Injectable } from '@nestjs/common';
import type { FeatureKey } from '@elevage/contracts';
import { BatchNotInFarmError, FeatureNotIncludedError, FinanceNotAllowedError, SubscriptionLockedError } from '../../domain/errors';
import { BatchInfo, EntitlementsPort, FarmAccessInfo, FarmPort } from '../../domain/ports/ports';

/** Les finances sont privées : seul le propriétaire de la ferme y accède. Écrire demande un abonnement actif qui inclut la fonction. Lire reste possible après expiration. */
@Injectable()
export class FinanceAccess {
  constructor(private readonly farms: FarmPort, private readonly entitlements: EntitlementsPort) {}

  async owner(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const farm = await this.farms.access(farmId, bearer);
    if (farm.myRole !== 'OWNER') throw new FinanceNotAllowedError();
    return farm;
  }

  /** Tout membre de la ferme (lecture de données sans montant). */
  async member(farmId: string, bearer: string): Promise<FarmAccessInfo> { return this.farms.access(farmId, bearer); }

  /** Propriétaire ou superviseur : le superviseur peut proposer des dépenses, jamais lire les finances. */
  async manager(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const farm = await this.farms.access(farmId, bearer);
    if (farm.myRole !== 'OWNER' && farm.myRole !== 'SUPERVISOR') throw new FinanceNotAllowedError();
    return farm;
  }

  /** Pour un enregistrement existant : sans accès à sa ferme, il est « introuvable ». */
  async ownerOf(farmId: string, bearer: string, notFound: () => Error): Promise<FarmAccessInfo> {
    let farm: FarmAccessInfo;
    try { farm = await this.farms.access(farmId, bearer); } catch { throw notFound(); }
    if (farm.myRole !== 'OWNER') throw notFound();
    return farm;
  }

  async writable(ownerId: string, feature: FeatureKey): Promise<void> {
    const e = await this.entitlements.get(ownerId);
    if (e.locked) throw new SubscriptionLockedError(e.state);
    if (!e.plan?.features.includes(feature)) throw new FeatureNotIncludedError(feature);
  }

  async batch(farm: FarmAccessInfo, batchId: string, bearer: string): Promise<BatchInfo> {
    const b = (await this.farms.batches(farm.farmId, bearer)).find((x) => x.id === batchId);
    if (!b) throw new BatchNotInFarmError();
    return b;
  }
  batches(farm: FarmAccessInfo, bearer: string): Promise<BatchInfo[]> { return this.farms.batches(farm.farmId, bearer); }
}
