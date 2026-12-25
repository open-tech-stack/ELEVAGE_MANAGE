import { FinanceEvents, SaleKind } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { assertNotFuture } from './day';
import type { DomainFact } from './domain-fact';
import { MAX_AMOUNT, amount, optionalText, text } from './money';

export interface SaleProps {
  id: string; farmId: string; ownerId: string; batchId: string | null; kind: SaleKind; label: string; quantity: number; unitPrice: number; total: number; buyerName: string | null;
  soldOn: Date; note: string | null; recordedBy: string; createdAt: Date; updatedAt: Date;
}
export interface NewSale { id: string; farmId: string; ownerId: string; batchId?: string | null; kind: SaleKind; label: string; quantity: number; unitPrice: number; buyerName?: string | null; soldOn: Date; note?: string | null; recordedBy: string; now: Date }

/** Note de vente enregistrée par le propriétaire (la plateforme n'encaisse rien). Le total est calculé : quantité × prix unitaire. */
export class Sale {
  private facts: DomainFact[] = [];
  private constructor(private props: SaleProps) {}
  static restore(p: SaleProps): Sale { return new Sale({ ...p }); }

  static create(i: NewSale): Sale {
    assertNotFuture(i.soldOn, i.now, 'La date de la vente');
    const quantity = amount(i.quantity, 'Quantité'); const unitPrice = amount(i.unitPrice, 'Prix unitaire', { min: 0 });
    const s = new Sale({
      id: i.id, farmId: i.farmId, ownerId: i.ownerId, batchId: i.batchId ?? null, kind: i.kind, label: text(i.label, 2, 120, 'Libellé'), quantity, unitPrice, total: Sale.total(quantity, unitPrice),
      buyerName: optionalText(i.buyerName, 100, 'Acheteur'), soldOn: i.soldOn, note: optionalText(i.note, 500, 'Note'), recordedBy: i.recordedBy, createdAt: i.now, updatedAt: i.now,
    });
    s.facts.push({ type: FinanceEvents.SaleRecorded, payload: s.eventPayload(), actorId: i.recordedBy });
    return s;
  }

  get id() { return this.props.id; }
  get snapshot(): Readonly<SaleProps> { return this.props; }

  update(c: { kind?: SaleKind; label?: string; quantity?: number; unitPrice?: number; buyerName?: string | null; soldOn?: Date; note?: string | null; batchId?: string | null }, now: Date): void {
    if (c.kind) this.props.kind = c.kind;
    if (c.label !== undefined) this.props.label = text(c.label, 2, 120, 'Libellé');
    if (c.quantity !== undefined) this.props.quantity = amount(c.quantity, 'Quantité');
    if (c.unitPrice !== undefined) this.props.unitPrice = amount(c.unitPrice, 'Prix unitaire', { min: 0 });
    if (c.buyerName !== undefined) this.props.buyerName = optionalText(c.buyerName, 100, 'Acheteur');
    if (c.soldOn) { assertNotFuture(c.soldOn, now, 'La date de la vente'); this.props.soldOn = c.soldOn; }
    if (c.note !== undefined) this.props.note = optionalText(c.note, 500, 'Note');
    if (c.batchId !== undefined) this.props.batchId = c.batchId;
    this.props.total = Sale.total(this.props.quantity, this.props.unitPrice);
    this.props.updatedAt = now;
  }
  markDeleted(by: string): void { this.facts.push({ type: FinanceEvents.SaleDeleted, payload: this.eventPayload(), actorId: by }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  private static total(q: number, p: number): number { const t = q * p; if (t > MAX_AMOUNT) throw new ValidationError('Le total de la vente est trop élevé'); return t; }
  /** Aucun montant dans les événements ; la quantité suffit à suivre l'écoulement d'un lot. */
  private eventPayload(): Record<string, unknown> { const p = this.props; return { saleId: p.id, farmId: p.farmId, ownerId: p.ownerId, batchId: p.batchId, kind: p.kind, quantity: p.quantity, soldOn: p.soldOn.toISOString().slice(0, 10) }; }
}
