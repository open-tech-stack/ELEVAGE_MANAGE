import { BatchEventType, ProductionEvents } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { assertNotFuture } from './day';
import type { DomainFact } from './domain-fact';

export interface BatchEventProps {
  id: string; farmId: string; ownerId: string; batchId: string; type: BatchEventType; count: number | null; kg: number | null; avgWeightG: number | null; sampleSize: number | null;
  temp: number | null; ph: number | null; o2: number | null; stockItemId: string | null; note: string | null; occurredOn: Date; occurredAt: string; recordedBy: string; createdAt: Date;
}
export interface NewBatchEvent {
  id: string; farmId: string; ownerId: string; batchId: string; type: BatchEventType; count?: number; kg?: number; avgWeightG?: number; sampleSize?: number; temp?: number; ph?: number; o2?: number;
  stockItemId?: string | null; note?: string | null; occurredOn: Date; occurredAt?: string; recordedBy: string; now: Date;
}

const inRange = (v: number | undefined, min: number, max: number, label: string): number | null => {
  if (v === undefined) return null;
  if (!Number.isFinite(v) || v < min || v > max) throw new ValidationError(`${label} doit être compris entre ${min} et ${max}`);
  return v;
};

/** Une ligne du journal du lot. Elle ne se modifie pas : on supprime puis on ressaisit. Les pertes par mortalité restent dans le service health ; aucune vente ici. */
export class BatchEvent {
  private facts: DomainFact[] = [];
  private constructor(private readonly props: BatchEventProps) {}
  static restore(p: BatchEventProps): BatchEvent { return new BatchEvent({ ...p }); }

  static create(i: NewBatchEvent, batch: { startedOn: Date }): BatchEvent {
    assertNotFuture(i.occurredOn, i.now, 'La date');
    if (i.occurredOn.getTime() < batch.startedOn.getTime()) throw new ValidationError('La date ne peut pas précéder le début du lot');
    const time = i.occurredAt ?? i.now.toISOString().slice(11, 16);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new ValidationError('L\u2019heure doit être au format HH:MM');
    const note = i.note?.trim() || null;
    if (note && note.length > 500) throw new ValidationError('La note est limitée à 500 caractères');
    const p: BatchEventProps = { id: i.id, farmId: i.farmId, ownerId: i.ownerId, batchId: i.batchId, type: i.type, count: null, kg: null, avgWeightG: null, sampleSize: null, temp: null, ph: null, o2: null, stockItemId: null, note, occurredOn: i.occurredOn, occurredAt: time, recordedBy: i.recordedBy, createdAt: i.now };
    switch (i.type) {
      case BatchEventType.Feeding:
        if (i.kg === undefined) throw new ValidationError('La quantité distribuée (kg) est obligatoire');
        p.kg = inRange(i.kg, 0.001, 10_000, 'La quantité distribuée');
        p.stockItemId = i.stockItemId ?? null;
        break;
      case BatchEventType.Weighing:
        if (i.avgWeightG === undefined) throw new ValidationError('Le poids moyen (g) est obligatoire');
        p.avgWeightG = inRange(i.avgWeightG, 0.1, 50_000, 'Le poids moyen');
        if (i.sampleSize !== undefined) { if (!Number.isInteger(i.sampleSize) || i.sampleSize < 1) throw new ValidationError('L\u2019échantillon doit être un entier positif'); p.sampleSize = i.sampleSize; }
        break;
      case BatchEventType.Water:
        p.temp = inRange(i.temp, 0, 50, 'La température'); p.ph = inRange(i.ph, 0, 14, 'Le pH'); p.o2 = inRange(i.o2, 0, 30, 'L\u2019oxygène dissous');
        if (p.temp === null && p.ph === null && p.o2 === null) throw new ValidationError('Renseignez au moins une mesure (température, pH ou oxygène)');
        break;
      case BatchEventType.Note:
        if (!note) throw new ValidationError('La note est obligatoire');
        break;
      case BatchEventType.Add: case BatchEventType.Loss:
        if (i.count === undefined || !Number.isInteger(i.count) || i.count < 1 || i.count > 1_000_000) throw new ValidationError('Le nombre d\u2019animaux doit être un entier positif');
        p.count = i.count;
        break;
    }
    const e = new BatchEvent(p);
    e.facts.push({ type: ProductionEvents.BatchEventRecorded, payload: e.eventPayload(), actorId: i.recordedBy });
    return e;
  }

  get id() { return this.props.id; }
  get snapshot(): Readonly<BatchEventProps> { return this.props; }
  markDeleted(by: string): void { this.facts.push({ type: ProductionEvents.BatchEventDeleted, payload: this.eventPayload(), actorId: by }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  private eventPayload(): Record<string, unknown> {
    const p = this.props;
    return { batchEventId: p.id, farmId: p.farmId, ownerId: p.ownerId, batchId: p.batchId, type: p.type, count: p.count, kg: p.kg, avgWeightG: p.avgWeightG, occurredOn: p.occurredOn.toISOString().slice(0, 10) };
  }
}
