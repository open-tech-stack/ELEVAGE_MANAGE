import { FarmEvents } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import type { DomainFact } from './domain-fact';

export interface FarmProps { id: string; ownerId: string; name: string; location: string | null; notes: string | null; suspendedAt: Date | null; suspendedReason: string | null; lateAfterHours: number; lowStockDays: number; mortalityAlertPct: number; supervisorSeesMargin: boolean; createdAt: Date; updatedAt: Date }

export class Farm {
  private facts: DomainFact[] = [];
  private constructor(private props: FarmProps) {}
  static restore(p: FarmProps): Farm { return new Farm({ ...p }); }

  static create(i: { id: string; ownerId: string; name: string; location?: string | null; notes?: string | null; now: Date }): Farm {
    const f = new Farm({ id: i.id, ownerId: i.ownerId, name: Farm.cleanName(i.name), location: i.location?.trim() || null, notes: i.notes?.trim() || null, suspendedAt: null, suspendedReason: null, lateAfterHours: 2, lowStockDays: 3, mortalityAlertPct: 5, supervisorSeesMargin: false, createdAt: i.now, updatedAt: i.now });
    f.facts.push({ type: FarmEvents.FarmCreated, payload: { farmId: f.id, ownerId: i.ownerId, name: f.props.name }, actorId: i.ownerId });
    return f;
  }

  get id() { return this.props.id; }
  get ownerId() { return this.props.ownerId; }
  get snapshot(): Readonly<FarmProps> { return this.props; }
  isOwnedBy(userId: string): boolean { return this.props.ownerId === userId; }

  update(c: { name?: string; location?: string | null; notes?: string | null; lateAfterHours?: number; lowStockDays?: number; mortalityAlertPct?: number; supervisorSeesMargin?: boolean }, now: Date): void {
    if (c.name !== undefined) this.props.name = Farm.cleanName(c.name);
    if (c.location !== undefined) this.props.location = c.location?.trim() || null;
    if (c.notes !== undefined) this.props.notes = c.notes?.trim() || null;
    if (c.lateAfterHours !== undefined) this.props.lateAfterHours = c.lateAfterHours;
    if (c.lowStockDays !== undefined) this.props.lowStockDays = c.lowStockDays;
    if (c.mortalityAlertPct !== undefined) this.props.mortalityAlertPct = c.mortalityAlertPct;
    if (c.supervisorSeesMargin !== undefined) this.props.supervisorSeesMargin = c.supervisorSeesMargin;
    this.props.updatedAt = now;
    this.facts.push({ type: FarmEvents.FarmUpdated, payload: { farmId: this.id, name: this.props.name }, actorId: this.ownerId });
  }

  get isSuspended(): boolean { return this.props.suspendedAt !== null; }
  /** Suspension par Open Numeric : le motif est montré au propriétaire. */
  suspend(reason: string, by: string, now: Date): void {
    const r = reason.trim();
    if (r.length < 3 || r.length > 300) throw new ValidationError('Motif : de 3 à 300 caractères');
    this.props.suspendedAt = now; this.props.suspendedReason = r; this.props.updatedAt = now;
    this.facts.push({ type: FarmEvents.FarmSuspended, payload: { farmId: this.id, ownerId: this.ownerId }, actorId: by });
  }
  resume(by: string, now: Date): void {
    this.props.suspendedAt = null; this.props.suspendedReason = null; this.props.updatedAt = now;
    this.facts.push({ type: FarmEvents.FarmResumed, payload: { farmId: this.id, ownerId: this.ownerId }, actorId: by });
  }

  markDeleted(): void { this.facts.push({ type: FarmEvents.FarmDeleted, payload: { farmId: this.id, ownerId: this.ownerId }, actorId: this.ownerId }); }

  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  private static cleanName(n: string): string {
    const v = n.trim();
    if (v.length < 2 || v.length > 80) throw new ValidationError('Le nom de la ferme doit avoir de 2 à 80 caractères');
    return v;
  }
}
