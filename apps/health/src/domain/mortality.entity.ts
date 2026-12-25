import { HealthEvents, MortalityCause } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { assertNotFuture } from './day';
import type { DomainFact } from './domain-fact';

export interface MortalityProps {
  id: string; farmId: string; ownerId: string; batchId: string; count: number; cause: MortalityCause; occurredOn: Date; note: string | null; incidentId: string | null; recordedBy: string; createdAt: Date;
}
export interface NewMortality { id: string; farmId: string; ownerId: string; batchId: string; count: number; cause: MortalityCause; occurredOn: Date; note?: string | null; incidentId?: string | null; recordedBy: string; now: Date }

/** Pertes constatées dans un lot. Elles ne se modifient pas : on supprime puis on ressaisit, pour garder un historique fiable. */
export class Mortality {
  private facts: DomainFact[] = [];
  private constructor(private props: MortalityProps) {}
  static restore(p: MortalityProps): Mortality { return new Mortality({ ...p }); }

  static create(i: NewMortality, batch: { startedOn: Date }): Mortality {
    if (!Number.isInteger(i.count) || i.count < 1) throw new ValidationError('Le nombre de pertes doit être un entier positif');
    assertNotFuture(i.occurredOn, i.now, 'La date des pertes');
    if (i.occurredOn.getTime() < batch.startedOn.getTime()) throw new ValidationError('Les pertes ne peuvent pas précéder le début du lot');
    const note = i.note?.trim() || null;
    if (note && note.length > 500) throw new ValidationError('La note est limitée à 500 caractères');
    const m = new Mortality({ id: i.id, farmId: i.farmId, ownerId: i.ownerId, batchId: i.batchId, count: i.count, cause: i.cause, occurredOn: i.occurredOn, note, incidentId: i.incidentId ?? null, recordedBy: i.recordedBy, createdAt: i.now });
    m.facts.push({ type: HealthEvents.MortalityRecorded, payload: m.eventPayload(), actorId: i.recordedBy });
    return m;
  }

  get id() { return this.props.id; }
  get snapshot(): Readonly<MortalityProps> { return this.props; }
  markDeleted(by: string): void { this.facts.push({ type: HealthEvents.MortalityDeleted, payload: this.eventPayload(), actorId: by }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  private eventPayload(): Record<string, unknown> {
    const p = this.props;
    return { mortalityId: p.id, farmId: p.farmId, ownerId: p.ownerId, batchId: p.batchId, count: p.count, cause: p.cause, occurredOn: p.occurredOn.toISOString().slice(0, 10) };
  }
}
