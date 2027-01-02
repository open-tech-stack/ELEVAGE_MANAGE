import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import type { Species } from '@elevage/contracts';
import { Batch } from '../../domain/batch.entity';
import { BatchNotFoundError } from '../../domain/errors';
import { BatchRepository } from '../../domain/ports/repositories';
import { FarmsMapper } from '../mappers';
import { FarmAccess } from '../services/farm-access.service';
import { BatchView } from '../views';

@Injectable()
export class StartBatchUseCase {
  constructor(private readonly access: FarmAccess, private readonly batches: BatchRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: FarmsMapper) {}
  async execute(c: { ownerId: string; farmId: string; species: Species; name: string; initialCount: number; startedOn: Date; notes?: string | null }): Promise<BatchView> {
    const farm = await this.access.ownedFarm(c.farmId, c.ownerId);
    const ent = await this.access.writable(c.ownerId);
    FarmAccess.assertBelowLimit('lots en cours', ent.plan!.limits.batches, await this.batches.countActiveByOwner(c.ownerId));
    const batch = Batch.start({ id: this.ids.next(), farmId: farm.id, ownerId: c.ownerId, species: c.species, name: c.name, initialCount: c.initialCount, startedOn: c.startedOn, notes: c.notes, now: this.clock.now() });
    await this.batches.save(batch);
    return this.mapper.batch(batch);
  }
}

@Injectable()
export class ManageBatchUseCase {
  constructor(private readonly access: FarmAccess, private readonly batches: BatchRepository, private readonly clock: Clock, private readonly mapper: FarmsMapper) {}

  private async load(ownerId: string, farmId: string, batchId: string): Promise<Batch> {
    await this.access.ownedFarm(farmId, ownerId);
    await this.access.writable(ownerId);
    const b = await this.batches.find(batchId);
    if (!b || b.farmId !== farmId) throw new BatchNotFoundError();
    return b;
  }
  async update(c: { ownerId: string; farmId: string; batchId: string; name?: string; initialCount?: number; notes?: string | null; building?: string | null; saleDay?: number; salePrice?: number; priceFeed?: number; priceYoung?: number }): Promise<BatchView> {
    const b = await this.load(c.ownerId, c.farmId, c.batchId);
    b.update({ name: c.name, initialCount: c.initialCount, notes: c.notes, building: c.building, saleDay: c.saleDay, salePrice: c.salePrice, priceFeed: c.priceFeed, priceYoung: c.priceYoung }, this.clock.now());
    await this.batches.save(b);
    return this.mapper.batch(b);
  }
  async close(c: { ownerId: string; farmId: string; batchId: string; closedOn?: Date }): Promise<BatchView> {
    const b = await this.load(c.ownerId, c.farmId, c.batchId);
    const now = this.clock.now();
    b.close(c.closedOn ?? now, now);
    await this.batches.save(b);
    return this.mapper.batch(b);
  }
  async remove(c: { ownerId: string; farmId: string; batchId: string }): Promise<void> {
    const b = await this.load(c.ownerId, c.farmId, c.batchId);
    b.markDeleted();
    await this.batches.delete(b);
  }
}

/** Le propriétaire et les superviseurs voient tous les lots ; un agent voit son périmètre. */
@Injectable()
export class ListBatchesUseCase {
  constructor(private readonly access: FarmAccess, private readonly batches: BatchRepository, private readonly mapper: FarmsMapper) {}
  async execute(c: { farmId: string; userId: string; status?: 'ACTIVE' | 'CLOSED' }): Promise<BatchView[]> {
    const { farm, member } = await this.access.readableFarm(c.farmId, c.userId);
    const all = await this.batches.listByFarm(farm.id, { status: c.status });
    return all.filter((b) => !member || member.canSee({ id: b.id, species: b.snapshot.species })).map((b) => this.mapper.batch(b));
  }
}
