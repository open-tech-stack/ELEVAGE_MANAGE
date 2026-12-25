import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import type { IncidentCategory, IncidentSeverity, Page } from '@elevage/contracts';
import { Incident } from '../../domain/incident.entity';
import { HealthNotAllowedError, IncidentNotFoundError } from '../../domain/errors';
import { IncidentRepository, PageRequest } from '../../domain/ports/ports';
import { HealthMapper } from '../mappers';
import { HealthAccess } from '../services/health-access.service';
import { IncidentView } from '../views';

export interface Caller { userId: string; bearer: string }

@Injectable()
export class ReportIncidentUseCase {
  constructor(private readonly access: HealthAccess, private readonly incidents: IncidentRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: HealthMapper) {}

  /** Tout membre de la ferme peut signaler : un agent est le premier à voir un problème. */
  async execute(c: Caller & { farmId: string; category: IncidentCategory; severity: IncidentSeverity; title: string; description?: string | null; affectedCount?: number | null; batchId?: string | null; observedOn?: Date }): Promise<IncidentView> {
    const farm = await this.access.farm(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId);
    if (c.batchId) await this.access.batch(farm, c.batchId, c.bearer);
    const now = this.clock.now();
    const incident = Incident.create({ id: this.ids.next(), farmId: farm.farmId, ownerId: farm.ownerId, batchId: c.batchId, category: c.category, severity: c.severity, title: c.title, description: c.description, affectedCount: c.affectedCount, observedOn: c.observedOn ?? now, reportedBy: c.userId, now });
    await this.incidents.save(incident);
    return this.mapper.incident(incident);
  }
}

@Injectable()
export class IncidentLoader {
  constructor(private readonly access: HealthAccess, private readonly incidents: IncidentRepository) {}
  async load(incidentId: string, bearer: string) {
    const incident = await this.incidents.find(incidentId);
    if (!incident) throw new IncidentNotFoundError();
    const farm = await this.access.farmOf(incident.farmId, bearer, () => new IncidentNotFoundError());
    return { incident, farm };
  }
}

@Injectable()
export class GetIncidentUseCase {
  constructor(private readonly loader: IncidentLoader, private readonly mapper: HealthMapper) {}
  async execute(c: Caller & { incidentId: string }): Promise<IncidentView> { return this.mapper.incident((await this.loader.load(c.incidentId, c.bearer)).incident); }
}

@Injectable()
export class ListIncidentsUseCase {
  constructor(private readonly access: HealthAccess, private readonly incidents: IncidentRepository, private readonly mapper: HealthMapper) {}
  async execute(c: Caller & { farmId: string; status?: string; batchId?: string; severity?: string; category?: string; page: PageRequest }): Promise<Page<IncidentView>> {
    await this.access.farm(c.farmId, c.bearer);
    const r = await this.incidents.search({ farmId: c.farmId, status: c.status, batchId: c.batchId, severity: c.severity, category: c.category }, c.page);
    return { items: r.items.map((i) => this.mapper.incident(i)), meta: r.meta };
  }
}

@Injectable()
export class UpdateIncidentUseCase {
  constructor(private readonly loader: IncidentLoader, private readonly access: HealthAccess, private readonly incidents: IncidentRepository, private readonly clock: Clock, private readonly mapper: HealthMapper) {}
  async execute(c: Caller & { incidentId: string; category?: IncidentCategory; severity?: IncidentSeverity; title?: string; description?: string | null; affectedCount?: number | null; batchId?: string | null }): Promise<IncidentView> {
    const { incident, farm } = await this.loader.load(c.incidentId, c.bearer);
    if (farm.myRole === 'AGENT') throw new HealthNotAllowedError();
    await this.access.writable(farm.ownerId);
    if (c.batchId) await this.access.batch(farm, c.batchId, c.bearer);
    incident.update({ category: c.category, severity: c.severity, title: c.title, description: c.description, affectedCount: c.affectedCount, batchId: c.batchId }, c.userId, this.clock.now());
    await this.incidents.save(incident);
    return this.mapper.incident(incident);
  }
}

@Injectable()
export class ResolveIncidentUseCase {
  constructor(private readonly loader: IncidentLoader, private readonly access: HealthAccess, private readonly incidents: IncidentRepository, private readonly clock: Clock, private readonly mapper: HealthMapper) {}
  async execute(c: Caller & { incidentId: string; note?: string | null; resolvedOn?: Date }): Promise<IncidentView> {
    const { incident, farm } = await this.loader.load(c.incidentId, c.bearer);
    if (farm.myRole === 'AGENT') throw new HealthNotAllowedError();
    await this.access.writable(farm.ownerId);
    const now = this.clock.now();
    incident.resolve({ by: c.userId, note: c.note, on: c.resolvedOn ?? now, now });
    await this.incidents.save(incident);
    return this.mapper.incident(incident);
  }
}

@Injectable()
export class DeleteIncidentUseCase {
  constructor(private readonly loader: IncidentLoader, private readonly access: HealthAccess, private readonly incidents: IncidentRepository) {}
  async execute(c: Caller & { incidentId: string }): Promise<void> {
    const { incident, farm } = await this.loader.load(c.incidentId, c.bearer);
    if (farm.myRole === 'AGENT') throw new HealthNotAllowedError();
    await this.access.writable(farm.ownerId);
    incident.markDeleted(c.userId);
    await this.incidents.delete(incident);
  }
}
