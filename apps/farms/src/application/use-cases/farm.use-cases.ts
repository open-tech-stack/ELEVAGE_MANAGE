import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { Farm } from '../../domain/farm.entity';
import { FarmHasActiveBatchesError, FarmNotFoundError, LastFarmError } from '../../domain/errors';
import { BatchRepository, FarmRepository, MemberRepository } from '../../domain/ports/repositories';
import { FarmsMapper } from '../mappers';
import { FarmAccess } from '../services/farm-access.service';
import { FarmContentProfile, FarmDetailView, FarmView } from '../views';

@Injectable()
export class CreateFarmUseCase {
  constructor(private readonly farms: FarmRepository, private readonly access: FarmAccess, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: FarmsMapper) {}
  async execute(i: { ownerId: string; name: string; location?: string | null; notes?: string | null }): Promise<FarmView> {
    const ent = await this.access.writable(i.ownerId);
    FarmAccess.assertBelowLimit('fermes', ent.plan!.limits.farms, await this.farms.countOwned(i.ownerId));
    const farm = Farm.create({ id: this.ids.next(), ownerId: i.ownerId, name: i.name, location: i.location, notes: i.notes, now: this.clock.now() });
    await this.farms.save(farm);
    return this.mapper.farm(farm, 'OWNER');
  }
}

@Injectable()
export class UpdateFarmUseCase {
  constructor(private readonly farms: FarmRepository, private readonly access: FarmAccess, private readonly clock: Clock, private readonly mapper: FarmsMapper) {}
  async execute(i: { farmId: string; ownerId: string; name?: string; location?: string | null; notes?: string | null; lateAfterHours?: number; lowStockDays?: number; mortalityAlertPct?: number; supervisorSeesMargin?: boolean }): Promise<FarmView> {
    const farm = await this.access.ownedFarm(i.farmId, i.ownerId);
    await this.access.writable(i.ownerId);
    farm.update({ name: i.name, location: i.location, notes: i.notes, lateAfterHours: i.lateAfterHours, lowStockDays: i.lowStockDays, mortalityAlertPct: i.mortalityAlertPct, supervisorSeesMargin: i.supervisorSeesMargin }, this.clock.now());
    await this.farms.save(farm);
    return this.mapper.farm(farm, 'OWNER');
  }
}

/** Le propriétaire peut supprimer une ferme, sauf sa dernière, et seulement quand tous ses lots sont clôturés. */
@Injectable()
export class DeleteFarmUseCase {
  constructor(private readonly farms: FarmRepository, private readonly batches: BatchRepository, private readonly access: FarmAccess) {}
  async execute(i: { farmId: string; ownerId: string }): Promise<void> {
    const farm = await this.access.ownedFarm(i.farmId, i.ownerId);
    await this.access.writable(i.ownerId);
    if ((await this.farms.countOwned(i.ownerId)) <= 1) throw new LastFarmError();
    const active = await this.batches.countActiveByFarm(farm.id);
    if (active > 0) throw new FarmHasActiveBatchesError(active);
    farm.markDeleted();
    await this.farms.delete(farm);
  }
}

/** Mes fermes : celles que je possède et celles où je travaille. */
@Injectable()
export class ListMyFarmsUseCase {
  constructor(private readonly farms: FarmRepository, private readonly members: MemberRepository, private readonly mapper: FarmsMapper) {}
  async execute(userId: string): Promise<FarmView[]> {
    const owned = await this.farms.listOwned(userId);
    const memberships = (await this.members.listByUser(userId)).filter((m) => m.snapshot.active);
    const others = await this.farms.listByIds(memberships.map((m) => m.farmId));
    const roleOf = new Map(memberships.map((m) => [m.farmId, m.role]));
    return [...owned.map((f) => this.mapper.farm(f, 'OWNER')), ...others.map((f) => this.mapper.farm(f, roleOf.get(f.id)!))];
  }
}

@Injectable()
export class GetFarmUseCase {
  constructor(private readonly access: FarmAccess, private readonly members: MemberRepository, private readonly batches: BatchRepository, private readonly mapper: FarmsMapper) {}
  async execute(i: { farmId: string; userId: string }): Promise<FarmDetailView> {
    const { farm, member } = await this.access.readableFarm(i.farmId, i.userId);
    const all = await this.batches.listByFarm(farm.id);
    const active = all.filter((b) => b.status === 'ACTIVE').length;
    return { ...this.mapper.farm(farm, member?.role ?? 'OWNER'), counts: { members: (await this.members.listByFarm(farm.id)).length, activeBatches: active, closedBatches: all.length - active } };
  }
}

/** Contenu de la ferme (espèces, âges des lots) : le service content s'en sert pour proposer les bons guides. */
@Injectable()
export class GetFarmContentProfileUseCase {
  constructor(private readonly access: FarmAccess, private readonly batches: BatchRepository, private readonly clock: Clock) {}
  async execute(i: { farmId: string; userId: string }): Promise<FarmContentProfile> {
    const { farm, member } = await this.access.readableFarm(i.farmId, i.userId);
    const now = this.clock.now();
    const visible = (await this.batches.listByFarm(farm.id)).filter((b) => !member || member.canSee({ id: b.id, species: b.snapshot.species }));
    const active = visible.filter((b) => b.status === 'ACTIVE');
    return {
      farmId: farm.id, species: [...new Set(active.map((b) => b.snapshot.species))], hasActiveBatches: active.length > 0,
      batches: visible.map((b) => ({ id: b.id, species: b.snapshot.species, status: b.status, ageDays: b.ageDays(now) })),
    };
  }
}

/** Open Numeric suspend une ferme (motif obligatoire, montré au propriétaire) ou lève la suspension. */
@Injectable()
export class SetFarmSuspensionUseCase {
  constructor(private readonly farms: FarmRepository, private readonly clock: Clock, private readonly mapper: FarmsMapper) {}
  async execute(i: { farmId: string; by: string; suspend: boolean; reason?: string }): Promise<FarmView> {
    const farm = await this.farms.find(i.farmId);
    if (!farm) throw new FarmNotFoundError();
    if (i.suspend) farm.suspend(i.reason ?? '', i.by, this.clock.now()); else farm.resume(i.by, this.clock.now());
    await this.farms.save(farm);
    return this.mapper.farm(farm, 'OWNER');
  }
}
