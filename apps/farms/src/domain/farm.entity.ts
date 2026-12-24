import { FarmEvents } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import type { DomainFact } from './domain-fact';

export interface FarmProps { id: string; ownerId: string; name: string; location: string | null; notes: string | null; createdAt: Date; updatedAt: Date }

export class Farm {
  private facts: DomainFact[] = [];
  private constructor(private props: FarmProps) {}
  static restore(p: FarmProps): Farm { return new Farm({ ...p }); }

  static create(i: { id: string; ownerId: string; name: string; location?: string | null; notes?: string | null; now: Date }): Farm {
    const f = new Farm({ id: i.id, ownerId: i.ownerId, name: Farm.cleanName(i.name), location: i.location?.trim() || null, notes: i.notes?.trim() || null, createdAt: i.now, updatedAt: i.now });
    f.facts.push({ type: FarmEvents.FarmCreated, payload: { farmId: f.id, ownerId: i.ownerId, name: f.props.name }, actorId: i.ownerId });
    return f;
  }

  get id() { return this.props.id; }
  get ownerId() { return this.props.ownerId; }
  get snapshot(): Readonly<FarmProps> { return this.props; }
  isOwnedBy(userId: string): boolean { return this.props.ownerId === userId; }

  update(c: { name?: string; location?: string | null; notes?: string | null }, now: Date): void {
    if (c.name !== undefined) this.props.name = Farm.cleanName(c.name);
    if (c.location !== undefined) this.props.location = c.location?.trim() || null;
    if (c.notes !== undefined) this.props.notes = c.notes?.trim() || null;
    this.props.updatedAt = now;
    this.facts.push({ type: FarmEvents.FarmUpdated, payload: { farmId: this.id, name: this.props.name }, actorId: this.ownerId });
  }

  markDeleted(): void { this.facts.push({ type: FarmEvents.FarmDeleted, payload: { farmId: this.id, ownerId: this.ownerId }, actorId: this.ownerId }); }

  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  private static cleanName(n: string): string {
    const v = n.trim();
    if (v.length < 2 || v.length > 80) throw new ValidationError('Le nom de la ferme doit avoir de 2 à 80 caractères');
    return v;
  }
}
