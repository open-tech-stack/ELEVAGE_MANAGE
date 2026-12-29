import { Injectable } from '@nestjs/common';
import { BatchClosedError, BatchNotInFarmError, ProductionNotAllowedError, SubscriptionLockedError } from '../../domain/errors';
import { BatchInfo, EntitlementsPort, FarmAccessInfo, FarmPort } from '../../domain/ports/ports';

/** Tout membre de la ferme lit et enregistre le journal ; seuls propriétaire et superviseurs gèrent le stock, les protocoles et corrigent. */
@Injectable()
export class ProductionAccess {
  constructor(private readonly farms: FarmPort, private readonly entitlements: EntitlementsPort) {}
  farm(farmId: string, bearer: string): Promise<FarmAccessInfo> { return this.farms.access(farmId, bearer); }
  async manager(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const farm = await this.farms.access(farmId, bearer);
    if (farm.myRole === 'AGENT') throw new ProductionNotAllowedError();
    return farm;
  }
  /** Pour un enregistrement existant : l'accès à sa ferme décide s'il est visible (sinon il est « introuvable » pour l'appelant). */
  async farmOf(farmId: string, bearer: string, notFound: () => Error): Promise<FarmAccessInfo> {
    try { return await this.farms.access(farmId, bearer); } catch { throw notFound(); }
  }
  async writable(ownerId: string): Promise<void> {
    const e = await this.entitlements.get(ownerId);
    if (e.locked) throw new SubscriptionLockedError(e.state);
  }
  async batch(farm: FarmAccessInfo, batchId: string, bearer: string, opts: { active?: boolean } = {}): Promise<BatchInfo> {
    const b = (await this.farms.batches(farm.farmId, bearer)).find((x) => x.id === batchId);
    if (!b) throw new BatchNotInFarmError();
    if (opts.active && !b.active) throw new BatchClosedError();
    return b;
  }
  batches(farm: FarmAccessInfo, bearer: string): Promise<BatchInfo[]> { return this.farms.batches(farm.farmId, bearer); }
}
