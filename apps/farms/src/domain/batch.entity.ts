import { BatchStatus, FarmEvents, Species } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { BatchClosedError } from './errors';
import type { DomainFact } from './domain-fact';

export interface BatchProps {
  id: string; farmId: string; ownerId: string; species: Species; name: string; initialCount: number; startedOn: Date; status: BatchStatus; closedOn: Date | null; notes: string | null; building: string | null; saleDay: number | null; salePrice: number | null; priceFeed: number | null; priceYoung: number | null; createdAt: Date; updatedAt: Date;
}

/** Lot d'élevage (bande de poulets de chair, bassin de silures…). */
export class Batch {
  private facts: DomainFact[] = [];
  private constructor(private props: BatchProps) {}
  static restore(p: BatchProps): Batch { return new Batch({ ...p }); }

  static start(i: { id: string; farmId: string; ownerId: string; species: Species; name: string; initialCount: number; startedOn: Date; notes?: string | null; now: Date }): Batch {
    Batch.assertCount(i.initialCount);
    if (i.startedOn.getTime() > i.now.getTime() + 86_400_000) throw new ValidationError('La date de mise en place ne peut pas être dans le futur');
    const b = new Batch({ id: i.id, farmId: i.farmId, ownerId: i.ownerId, species: i.species, name: Batch.cleanName(i.name), initialCount: i.initialCount, startedOn: i.startedOn, status: 'ACTIVE', closedOn: null, building: null, saleDay: null, salePrice: null, priceFeed: null, priceYoung: null, notes: i.notes?.trim() || null, createdAt: i.now, updatedAt: i.now });
    b.facts.push({ type: FarmEvents.BatchStarted, payload: { farmId: i.farmId, ownerId: i.ownerId, batchId: b.id, species: i.species, initialCount: i.initialCount, startedOn: i.startedOn.toISOString().slice(0, 10) }, actorId: i.ownerId });
    return b;
  }

  get id() { return this.props.id; }
  get farmId() { return this.props.farmId; }
  get status() { return this.props.status; }
  get snapshot(): Readonly<BatchProps> { return this.props; }
  ageDays(now: Date): number {
    const end = this.props.closedOn ?? now;
    return Math.max(0, Math.floor((end.getTime() - this.props.startedOn.getTime()) / 86_400_000));
  }

  update(c: { name?: string; initialCount?: number; notes?: string | null; building?: string | null; saleDay?: number; salePrice?: number; priceFeed?: number; priceYoung?: number }, now: Date): void {
    if (this.props.status === 'CLOSED') throw new BatchClosedError();
    if (c.name !== undefined) this.props.name = Batch.cleanName(c.name);
    if (c.initialCount !== undefined) { Batch.assertCount(c.initialCount); this.props.initialCount = c.initialCount; }
    if (c.notes !== undefined) this.props.notes = c.notes?.trim() || null;
    if (c.building !== undefined) this.props.building = c.building?.trim().slice(0, 80) || null;
    if (c.saleDay !== undefined) this.props.saleDay = c.saleDay;
    if (c.salePrice !== undefined) this.props.salePrice = c.salePrice;
    if (c.priceFeed !== undefined) this.props.priceFeed = c.priceFeed;
    if (c.priceYoung !== undefined) this.props.priceYoung = c.priceYoung;
    this.props.updatedAt = now;
    this.facts.push({ type: FarmEvents.BatchUpdated, payload: { farmId: this.farmId, ownerId: this.props.ownerId, batchId: this.id }, actorId: this.props.ownerId });
  }

  close(on: Date, now: Date): void {
    if (this.props.status === 'CLOSED') throw new BatchClosedError();
    if (on.getTime() < this.props.startedOn.getTime()) throw new ValidationError('La clôture ne peut pas précéder la mise en place');
    this.props.status = 'CLOSED'; this.props.closedOn = on; this.props.updatedAt = now;
    this.facts.push({ type: FarmEvents.BatchClosed, payload: { farmId: this.farmId, ownerId: this.props.ownerId, batchId: this.id, closedOn: on.toISOString().slice(0, 10) }, actorId: this.props.ownerId });
  }

  markDeleted(): void { this.facts.push({ type: FarmEvents.BatchDeleted, payload: { farmId: this.farmId, ownerId: this.props.ownerId, batchId: this.id }, actorId: this.props.ownerId }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }

  private static cleanName(n: string): string { const v = n.trim(); if (v.length < 2 || v.length > 80) throw new ValidationError('Le nom du lot doit avoir de 2 à 80 caractères'); return v; }
  private static assertCount(n: number): void { if (!Number.isInteger(n) || n < 1 || n > 1_000_000) throw new ValidationError('L\u2019effectif doit être un entier entre 1 et 1 000 000'); }
}
