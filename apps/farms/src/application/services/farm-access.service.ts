import { Injectable } from '@nestjs/common';
import { FarmSuspendedError } from '@elevage/common';
import type { Entitlements } from '@elevage/contracts';
import { Farm } from '../../domain/farm.entity';
import { FarmNotFoundError, PlanLimitReachedError, SubscriptionLockedError } from '../../domain/errors';
import { Member } from '../../domain/member.entity';
import { EntitlementsPort } from '../../domain/ports/peers';
import { FarmRepository, MemberRepository } from '../../domain/ports/repositories';

export interface FarmContext { farm: Farm; member: Member | null }

/** Qui a le droit de voir ou de modifier une ferme, et ce que permet l'abonnement du propriétaire. Une ferme dont on n'a pas l'accès est « introuvable ». */
@Injectable()
export class FarmAccess {
  constructor(private readonly farms: FarmRepository, private readonly members: MemberRepository, private readonly entitlements: EntitlementsPort) {}

  /** Une ferme suspendue par Open Numeric ne répond plus (423) : le motif est dit à l'utilisateur. */
  static assertActive(farm: Farm): void {
    if (farm.isSuspended) throw new FarmSuspendedError(`Cette ferme est suspendue par Open Numeric : ${farm.snapshot.suspendedReason}`, { reason: farm.snapshot.suspendedReason });
  }

  async ownedFarm(farmId: string, userId: string): Promise<Farm> {
    const farm = await this.farms.find(farmId);
    if (!farm || !farm.isOwnedBy(userId)) throw new FarmNotFoundError();
    FarmAccess.assertActive(farm);
    return farm;
  }

  /** Propriétaire, ou membre actif de la ferme. */
  async readableFarm(farmId: string, userId: string): Promise<FarmContext> {
    const farm = await this.farms.find(farmId);
    if (!farm) throw new FarmNotFoundError();
    if (farm.isOwnedBy(userId)) { FarmAccess.assertActive(farm); return { farm, member: null }; }
    const member = await this.members.findInFarm(farmId, userId);
    if (!member || !member.snapshot.active) throw new FarmNotFoundError();
    FarmAccess.assertActive(farm);
    return { farm, member };
  }

  /** Écriture permise seulement si l'abonnement est actif. */
  async writable(ownerId: string): Promise<Entitlements> {
    const e = await this.entitlements.get(ownerId);
    if (e.locked || !e.plan) throw new SubscriptionLockedError(e.state);
    return e;
  }

  static assertBelowLimit(resource: string, limit: number, current: number): void {
    if (current >= limit) throw new PlanLimitReachedError(resource, limit, current);
  }
}
