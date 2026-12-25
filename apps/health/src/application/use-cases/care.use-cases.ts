import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import type { CareKind, Page } from '@elevage/contracts';
import { Care } from '../../domain/care.entity';
import { CareNotFoundError, HealthNotAllowedError } from '../../domain/errors';
import { CareRepository, PageRequest } from '../../domain/ports/ports';
import { HealthMapper } from '../mappers';
import { HealthAccess } from '../services/health-access.service';
import { CareView } from '../views';
import type { Caller } from './incident.use-cases';

/** Enregistre un soin (propriétaire ou superviseur). La plateforme garde ce que l'éleveur saisit : elle ne propose ni produit ni dose. */
@Injectable()
export class RecordCareUseCase {
  constructor(private readonly access: HealthAccess, private readonly care: CareRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: HealthMapper) {}

  async execute(c: Caller & { farmId: string; kind: CareKind; productName: string; administeredOn?: Date; withdrawalDays?: number | null; nextDueOn?: Date | null; batchId?: string | null; incidentId?: string | null; note?: string | null }): Promise<CareView> {
    const farm = await this.access.manager(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId);
    if (c.batchId) await this.access.batch(farm, c.batchId, c.bearer);
    if (c.incidentId) await this.access.incident(farm.farmId, c.incidentId);
    const now = this.clock.now();
    const care = Care.create({ id: this.ids.next(), farmId: farm.farmId, ownerId: farm.ownerId, batchId: c.batchId, incidentId: c.incidentId, kind: c.kind, productName: c.productName, administeredOn: c.administeredOn ?? now, withdrawalDays: c.withdrawalDays, nextDueOn: c.nextDueOn, note: c.note, recordedBy: c.userId, now });
    await this.care.closeFollowUps(farm.farmId, care.snapshot.batchId, care.snapshot.productName);
    await this.care.save(care);
    return this.mapper.care(care);
  }
}

@Injectable()
export class ListCareUseCase {
  constructor(private readonly access: HealthAccess, private readonly care: CareRepository, private readonly mapper: HealthMapper) {}
  async execute(c: Caller & { farmId: string; batchId?: string; kind?: string; from?: Date; to?: Date; page: PageRequest }): Promise<Page<CareView>> {
    await this.access.farm(c.farmId, c.bearer);
    const r = await this.care.search({ farmId: c.farmId, batchId: c.batchId, kind: c.kind, from: c.from, to: c.to }, c.page);
    return { items: r.items.map((x) => this.mapper.care(x)), meta: r.meta };
  }
}

@Injectable()
export class GetCareUseCase {
  constructor(private readonly access: HealthAccess, private readonly care: CareRepository, private readonly mapper: HealthMapper) {}
  async execute(c: Caller & { careId: string }): Promise<CareView> {
    const care = await this.care.find(c.careId);
    if (!care) throw new CareNotFoundError();
    await this.access.farmOf(care.snapshot.farmId, c.bearer, () => new CareNotFoundError());
    return this.mapper.care(care);
  }
}

@Injectable()
export class DeleteCareUseCase {
  constructor(private readonly access: HealthAccess, private readonly care: CareRepository) {}
  async execute(c: Caller & { careId: string }): Promise<void> {
    const care = await this.care.find(c.careId);
    if (!care) throw new CareNotFoundError();
    const farm = await this.access.farmOf(care.snapshot.farmId, c.bearer, () => new CareNotFoundError());
    if (farm.myRole === 'AGENT') throw new HealthNotAllowedError();
    await this.access.writable(farm.ownerId);
    care.markDeleted(c.userId);
    await this.care.delete(care);
  }
}
