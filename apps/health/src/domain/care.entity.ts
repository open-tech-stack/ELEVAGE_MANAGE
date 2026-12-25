import { CareKind, HealthEvents } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { addDays, assertNotFuture } from './day';
import type { DomainFact } from './domain-fact';

export interface CareProps {
  id: string; farmId: string; ownerId: string; batchId: string | null; incidentId: string | null; kind: CareKind; productName: string; administeredOn: Date;
  withdrawalDays: number | null; withdrawalEndsOn: Date | null; nextDueOn: Date | null; followUpOpen: boolean; note: string | null; recordedBy: string; createdAt: Date;
}
export interface NewCare {
  id: string; farmId: string; ownerId: string; batchId?: string | null; incidentId?: string | null; kind: CareKind; productName: string; administeredOn: Date;
  withdrawalDays?: number | null; nextDueOn?: Date | null; note?: string | null; recordedBy: string; now: Date;
}

/**
 * Soin enregistré par l'éleveur : vaccin, traitement, visite du vétérinaire.
 * Le délai d'attente est celui de l'étiquette ou du vétérinaire, saisi tel quel : la plateforme ne propose ni produit ni dose.
 */
export class Care {
  private facts: DomainFact[] = [];
  private constructor(private props: CareProps) {}
  static restore(p: CareProps): Care { return new Care({ ...p }); }

  static create(i: NewCare): Care {
    const productName = i.productName.trim();
    if (productName.length < 2 || productName.length > 120) throw new ValidationError('Le nom du produit doit avoir de 2 à 120 caractères');
    assertNotFuture(i.administeredOn, i.now, 'La date du soin');
    const days = i.withdrawalDays ?? null;
    if (days !== null && (!Number.isInteger(days) || days < 0 || days > 365)) throw new ValidationError('Le délai d\u2019attente doit être de 0 à 365 jours');
    if (i.nextDueOn && i.nextDueOn.getTime() <= i.administeredOn.getTime()) throw new ValidationError('Le prochain rappel doit suivre la date du soin');
    const note = i.note?.trim() || null;
    if (note && note.length > 500) throw new ValidationError('La note est limitée à 500 caractères');
    const c = new Care({
      id: i.id, farmId: i.farmId, ownerId: i.ownerId, batchId: i.batchId ?? null, incidentId: i.incidentId ?? null, kind: i.kind, productName, administeredOn: i.administeredOn,
      withdrawalDays: days, withdrawalEndsOn: days ? addDays(i.administeredOn, days) : null, nextDueOn: i.nextDueOn ?? null, followUpOpen: !!i.nextDueOn, note, recordedBy: i.recordedBy, createdAt: i.now,
    });
    c.facts.push({ type: HealthEvents.CareRecorded, payload: c.eventPayload(), actorId: i.recordedBy });
    return c;
  }

  get id() { return this.props.id; }
  get snapshot(): Readonly<CareProps> { return this.props; }
  markDeleted(by: string): void { this.facts.push({ type: HealthEvents.CareDeleted, payload: this.eventPayload(), actorId: by }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }

  private eventPayload(): Record<string, unknown> {
    const p = this.props;
    return {
      careId: p.id, farmId: p.farmId, ownerId: p.ownerId, batchId: p.batchId, kind: p.kind, administeredOn: p.administeredOn.toISOString().slice(0, 10),
      withdrawalEndsOn: p.withdrawalEndsOn?.toISOString().slice(0, 10) ?? null, nextDueOn: p.nextDueOn?.toISOString().slice(0, 10) ?? null,
    };
  }
}
