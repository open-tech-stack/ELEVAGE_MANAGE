import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import type { IncidentCategory, IncidentSeverity, Page } from '@elevage/contracts';
import { Incident } from '../../domain/incident.entity';
import { HealthNotAllowedError, IncidentNotFoundError, IncidentNotOpenError } from '../../domain/errors';
import { IncidentCommentRepository, IncidentRepository, PageRequest } from '../../domain/ports/ports';
import { ValidationError } from '@elevage/common';
import { HealthMapper } from '../mappers';
import { HealthAccess } from '../services/health-access.service';
import { IncidentCommentView, IncidentView } from '../views';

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

/** Un responsable prend l'incident en charge. */
@Injectable()
export class StartIncidentUseCase {
  constructor(private readonly loader: IncidentLoader, private readonly access: HealthAccess, private readonly incidents: IncidentRepository, private readonly clock: Clock, private readonly mapper: HealthMapper) {}
  async execute(c: Caller & { incidentId: string }): Promise<IncidentView> {
    const { incident, farm } = await this.loader.load(c.incidentId, c.bearer);
    if (farm.myRole === 'AGENT') throw new HealthNotAllowedError();
    await this.access.writable(farm.ownerId);
    incident.start(c.userId, this.clock.now());
    await this.incidents.save(incident);
    return this.mapper.incident(incident);
  }
}

/** Liste de contrôle : tout membre peut cocher les étapes. */
@Injectable()
export class SetChecklistUseCase {
  constructor(private readonly loader: IncidentLoader, private readonly access: HealthAccess, private readonly incidents: IncidentRepository, private readonly clock: Clock, private readonly mapper: HealthMapper) {}
  async execute(c: Caller & { incidentId: string; items: Array<{ label: string; done: boolean }> }): Promise<IncidentView> {
    const { incident, farm } = await this.loader.load(c.incidentId, c.bearer);
    await this.access.writable(farm.ownerId);
    incident.setChecklist(c.items, this.clock.now());
    await this.incidents.save(incident);
    return this.mapper.incident(incident);
  }
}

const commentView = (r: { id: string; incidentId: string; farmId: string; authorId: string; text: string | null; photo: string | null; createdAt: Date }): IncidentCommentView => ({ ...r, createdAt: r.createdAt.toISOString() });

@Injectable()
export class AddIncidentCommentUseCase {
  constructor(private readonly loader: IncidentLoader, private readonly access: HealthAccess, private readonly comments: IncidentCommentRepository, private readonly ids: IdGenerator, private readonly clock: Clock) {}
  async execute(c: Caller & { incidentId: string; text?: string | null; photo?: string | null }): Promise<IncidentCommentView> {
    const { incident, farm } = await this.loader.load(c.incidentId, c.bearer);
    await this.access.writable(farm.ownerId);
    if (incident.snapshot.status === 'RESOLVED') throw new IncidentNotOpenError();
    const text = c.text?.trim() || null; const photo = c.photo?.trim() || null;
    if (!text && !photo) throw new ValidationError('Écrivez un message ou joignez une photo');
    if (text && text.length > 1000) throw new ValidationError('Message : 1 000 caractères au plus');
    const rec = { id: this.ids.next(), incidentId: incident.id, farmId: incident.farmId, authorId: c.userId, text, photo, createdAt: this.clock.now() };
    await this.comments.add(rec);
    return commentView(rec);
  }
}

@Injectable()
export class ListIncidentCommentsUseCase {
  constructor(private readonly access: HealthAccess, private readonly comments: IncidentCommentRepository) {}
  /** Discussions des incidents de la ferme (les 500 derniers messages). */
  async execute(c: Caller & { farmId: string }): Promise<IncidentCommentView[]> {
    await this.access.farm(c.farmId, c.bearer);
    return (await this.comments.listByFarm(c.farmId, 500)).map(commentView);
  }
}
