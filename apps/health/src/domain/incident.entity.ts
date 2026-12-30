import { HealthEvents, IncidentCategory, IncidentSeverity, IncidentStatus } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { assertNotFuture } from './day';
import type { DomainFact } from './domain-fact';
import { IncidentNotOpenError } from './errors';

export interface IncidentProps {
  id: string; farmId: string; ownerId: string; batchId: string | null; category: IncidentCategory; severity: IncidentSeverity; status: IncidentStatus; title: string; description: string | null;
  affectedCount: number | null; observedOn: Date; reportedBy: string; createdAt: Date; updatedAt: Date; resolvedOn: Date | null; resolvedBy: string | null; resolutionNote: string | null; checklist: ChecklistItem[];
}
export interface ChecklistItem { label: string; done: boolean }
export interface NewIncident {
  id: string; farmId: string; ownerId: string; batchId?: string | null; category: IncidentCategory; severity: IncidentSeverity; title: string; description?: string | null;
  affectedCount?: number | null; observedOn: Date; reportedBy: string; now: Date;
}

export class Incident {
  private facts: DomainFact[] = [];
  private constructor(private props: IncidentProps) {}
  static restore(p: IncidentProps): Incident { return new Incident({ ...p }); }

  static create(i: NewIncident): Incident {
    assertNotFuture(i.observedOn, i.now, 'La date d\u2019observation');
    const x = new Incident({
      id: i.id, farmId: i.farmId, ownerId: i.ownerId, batchId: i.batchId ?? null, category: i.category, severity: i.severity, status: 'OPEN', title: Incident.title(i.title),
      description: Incident.text(i.description, 1000, 'La description'), affectedCount: Incident.count(i.affectedCount), observedOn: i.observedOn, reportedBy: i.reportedBy,
      createdAt: i.now, updatedAt: i.now, resolvedOn: null, resolvedBy: null, resolutionNote: null, checklist: [],
    });
    x.facts.push({ type: HealthEvents.IncidentReported, payload: x.eventPayload(), actorId: i.reportedBy });
    return x;
  }

  get id() { return this.props.id; }
  get farmId() { return this.props.farmId; }
  get snapshot(): Readonly<IncidentProps> { return this.props; }

  update(c: { category?: IncidentCategory; severity?: IncidentSeverity; title?: string; description?: string | null; affectedCount?: number | null; batchId?: string | null }, by: string, now: Date): void {
    this.assertOpen();
    if (c.category) this.props.category = c.category;
    if (c.severity) this.props.severity = c.severity;
    if (c.title !== undefined) this.props.title = Incident.title(c.title);
    if (c.description !== undefined) this.props.description = Incident.text(c.description, 1000, 'La description');
    if (c.affectedCount !== undefined) this.props.affectedCount = Incident.count(c.affectedCount);
    if (c.batchId !== undefined) this.props.batchId = c.batchId;
    this.props.updatedAt = now;
    this.facts.push({ type: HealthEvents.IncidentUpdated, payload: this.eventPayload(), actorId: by });
  }

  resolve(i: { by: string; note?: string | null; on: Date; now: Date }): void {
    this.assertOpen();
    if (i.on.getTime() < this.props.observedOn.getTime()) throw new ValidationError('La résolution ne peut pas précéder l\u2019observation');
    assertNotFuture(i.on, i.now, 'La date de résolution');
    this.props.status = 'RESOLVED'; this.props.resolvedOn = i.on; this.props.resolvedBy = i.by; this.props.resolutionNote = Incident.text(i.note, 500, 'La note'); this.props.updatedAt = i.now;
    this.facts.push({ type: HealthEvents.IncidentResolved, payload: this.eventPayload(), actorId: i.by });
  }

  /** Un responsable prend l'incident en charge : il passe « en traitement ». */
  start(by: string, now: Date): void {
    this.assertOpen();
    if (this.props.status === 'IN_PROGRESS') return;
    this.props.status = 'IN_PROGRESS'; this.props.updatedAt = now;
    this.facts.push({ type: HealthEvents.IncidentUpdated, payload: this.eventPayload(), actorId: by });
  }
  setChecklist(items: ChecklistItem[], now: Date): void {
    this.assertOpen();
    if (items.length > 20) throw new ValidationError('Vingt étapes au plus');
    this.props.checklist = items.map((i) => ({ label: Incident.title(i.label), done: !!i.done }));
    this.props.updatedAt = now;
  }
  markDeleted(by: string): void { this.facts.push({ type: HealthEvents.IncidentDeleted, payload: this.eventPayload(), actorId: by }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }

  private assertOpen(): void { if (this.props.status === 'RESOLVED') throw new IncidentNotOpenError(); }
  private eventPayload(): Record<string, unknown> {
    const p = this.props;
    return { incidentId: p.id, farmId: p.farmId, ownerId: p.ownerId, batchId: p.batchId, category: p.category, severity: p.severity, status: p.status, affectedCount: p.affectedCount, observedOn: p.observedOn.toISOString().slice(0, 10) };
  }
  private static title(t: string): string { const v = t.trim(); if (v.length < 2 || v.length > 120) throw new ValidationError('Le titre doit avoir de 2 à 120 caractères'); return v; }
  private static text(t: string | null | undefined, max: number, label: string): string | null { const v = t?.trim(); if (v && v.length > max) throw new ValidationError(`${label} est limitée à ${max} caractères`); return v || null; }
  private static count(n?: number | null): number | null { if (n == null) return null; if (!Number.isInteger(n) || n < 1) throw new ValidationError('Le nombre d\u2019animaux touchés doit être un entier positif'); return n; }
}
