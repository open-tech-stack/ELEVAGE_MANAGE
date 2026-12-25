import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import type { MortalityCause, Page } from '@elevage/contracts';
import { HealthNotAllowedError, MortalityExceedsBatchError, MortalityNotFoundError } from '../../domain/errors';
import { Mortality } from '../../domain/mortality.entity';
import { MortalityRepository, PageRequest } from '../../domain/ports/ports';
import { HealthMapper } from '../mappers';
import { HealthAccess } from '../services/health-access.service';
import { MortalityView } from '../views';
import type { Caller } from './incident.use-cases';

/** Enregistre des pertes dans un lot actif. Tout membre peut le faire ; le total ne peut pas dépasser l'effectif de départ. */
@Injectable()
export class RecordMortalityUseCase {
  constructor(private readonly access: HealthAccess, private readonly mortalities: MortalityRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: HealthMapper) {}

  async execute(c: Caller & { farmId: string; batchId: string; count: number; cause: MortalityCause; occurredOn?: Date; note?: string | null; incidentId?: string | null }): Promise<MortalityView> {
    const farm = await this.access.farm(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId);
    const batch = await this.access.batch(farm, c.batchId, c.bearer, { active: true });
    if (c.incidentId) await this.access.incident(farm.farmId, c.incidentId);
    const already = await this.mortalities.totalForBatch(batch.id);
    if (already + c.count > batch.initialCount) throw new MortalityExceedsBatchError(Math.max(0, batch.initialCount - already));
    const now = this.clock.now();
    const m = Mortality.create({ id: this.ids.next(), farmId: farm.farmId, ownerId: farm.ownerId, batchId: batch.id, count: c.count, cause: c.cause, occurredOn: c.occurredOn ?? now, note: c.note, incidentId: c.incidentId, recordedBy: c.userId, now }, batch);
    await this.mortalities.save(m);
    return this.mapper.mortality(m);
  }
}

@Injectable()
export class ListMortalitiesUseCase {
  constructor(private readonly access: HealthAccess, private readonly mortalities: MortalityRepository, private readonly mapper: HealthMapper) {}
  async execute(c: Caller & { farmId: string; batchId?: string; cause?: string; from?: Date; to?: Date; page: PageRequest }): Promise<Page<MortalityView>> {
    await this.access.farm(c.farmId, c.bearer);
    const r = await this.mortalities.search({ farmId: c.farmId, batchId: c.batchId, cause: c.cause, from: c.from, to: c.to }, c.page);
    return { items: r.items.map((m) => this.mapper.mortality(m)), meta: r.meta };
  }
}

@Injectable()
export class DeleteMortalityUseCase {
  constructor(private readonly access: HealthAccess, private readonly mortalities: MortalityRepository) {}
  async execute(c: Caller & { mortalityId: string }): Promise<void> {
    const m = await this.mortalities.find(c.mortalityId);
    if (!m) throw new MortalityNotFoundError();
    const farm = await this.access.farmOf(m.snapshot.farmId, c.bearer, () => new MortalityNotFoundError());
    if (farm.myRole === 'AGENT') throw new HealthNotAllowedError();
    await this.access.writable(farm.ownerId);
    m.markDeleted(c.userId);
    await this.mortalities.delete(m);
  }
}
