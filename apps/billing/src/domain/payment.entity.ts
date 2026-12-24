import { BillingEvents } from '@elevage/contracts';
import type { DomainFact } from './domain-fact';
import { AmountMismatchError, PaymentNotPendingError } from './errors';
import { ConflictError } from '@elevage/common';

export type PaymentStatus = 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | 'CANCELLED';
export type PaymentIntent = 'NEW' | 'RENEW' | 'CHANGE';

export interface PaymentProps {
  id: string; ownerId: string; planId: string; months: number; intent: PaymentIntent; method: string; status: PaymentStatus;
  expectedAmount: number; declaredAmount: number | null; payerNumber: string | null; declaredReference: string | null; declaredPaidAt: Date | null; submittedAt: Date;
  receivedAmount: number | null; receivedReference: string | null; receivedAt: Date | null; receivedFrom: string | null;
  verifiedBy: string | null; verifiedAt: Date | null; rejectionReason: string | null; note: string | null; createdAt: Date; updatedAt: Date;
}

export interface VerificationInput { receivedAmount: number; receivedReference: string | null; receivedAt: Date | null; receivedFrom: string | null; note?: string | null; by: string; now: Date }

/** Paiement d'un abonnement : déclaré par le propriétaire (Orange Money) puis vérifié par Open Numeric, ou enregistré directement (espèces, autre). */
export class Payment {
  private facts: DomainFact[] = [];
  private constructor(private props: PaymentProps) {}
  static restore(p: PaymentProps): Payment { return new Payment({ ...p }); }

  /** Déclaration du propriétaire : le montant déclaré doit être exactement le montant attendu. */
  static declare(i: { id: string; ownerId: string; planId: string; months: number; intent: PaymentIntent; method: string; expectedAmount: number; declaredAmount: number; payerNumber: string; reference: string | null; paidAt: Date | null; now: Date }): Payment {
    if (i.declaredAmount !== i.expectedAmount) throw new AmountMismatchError(i.expectedAmount, i.declaredAmount);
    const p = new Payment({
      id: i.id, ownerId: i.ownerId, planId: i.planId, months: i.months, intent: i.intent, method: i.method, status: 'SUBMITTED', expectedAmount: i.expectedAmount,
      declaredAmount: i.declaredAmount, payerNumber: i.payerNumber, declaredReference: i.reference, declaredPaidAt: i.paidAt, submittedAt: i.now,
      receivedAmount: null, receivedReference: null, receivedAt: null, receivedFrom: null, verifiedBy: null, verifiedAt: null, rejectionReason: null, note: null, createdAt: i.now, updatedAt: i.now,
    });
    p.facts.push({ type: BillingEvents.PaymentSubmitted, payload: { paymentId: p.id, ownerId: i.ownerId, planId: i.planId, amount: i.expectedAmount, method: i.method }, actorId: i.ownerId });
    return p;
  }

  /** Espèces ou autre moyen : Open Numeric a reçu l'argent, le paiement est vérifié d'emblée. */
  static recordManual(i: { id: string; ownerId: string; planId: string; months: number; intent: PaymentIntent; method: string; expectedAmount: number; receivedAmount: number; reference: string | null; note: string | null; by: string; now: Date }): Payment {
    if (i.receivedAmount !== i.expectedAmount) throw new AmountMismatchError(i.expectedAmount, i.receivedAmount);
    const p = new Payment({
      id: i.id, ownerId: i.ownerId, planId: i.planId, months: i.months, intent: i.intent, method: i.method, status: 'VERIFIED', expectedAmount: i.expectedAmount,
      declaredAmount: null, payerNumber: null, declaredReference: null, declaredPaidAt: null, submittedAt: i.now,
      receivedAmount: i.receivedAmount, receivedReference: i.reference, receivedAt: i.now, receivedFrom: null, verifiedBy: i.by, verifiedAt: i.now, rejectionReason: null, note: i.note, createdAt: i.now, updatedAt: i.now,
    });
    p.facts.push({ type: BillingEvents.PaymentVerified, payload: { paymentId: p.id, ownerId: i.ownerId, planId: i.planId, amount: i.receivedAmount, method: i.method }, actorId: i.by });
    return p;
  }

  get id() { return this.props.id; }
  get ownerId() { return this.props.ownerId; }
  get planId() { return this.props.planId; }
  get months() { return this.props.months; }
  get intent() { return this.props.intent; }
  get status() { return this.props.status; }
  get snapshot(): Readonly<PaymentProps> { return this.props; }

  /** Open Numeric a retrouvé l'argent dans son relevé : le montant reçu doit être exactement le montant attendu. */
  verify(i: VerificationInput): void {
    this.assertPending();
    if (i.receivedAmount !== this.props.expectedAmount) throw new AmountMismatchError(this.props.expectedAmount, i.receivedAmount);
    Object.assign(this.props, { status: 'VERIFIED', receivedAmount: i.receivedAmount, receivedReference: i.receivedReference, receivedAt: i.receivedAt ?? i.now, receivedFrom: i.receivedFrom, verifiedBy: i.by, verifiedAt: i.now, note: i.note ?? null, updatedAt: i.now });
    this.facts.push({ type: BillingEvents.PaymentVerified, payload: { paymentId: this.id, ownerId: this.ownerId, planId: this.planId, amount: i.receivedAmount, method: this.props.method }, actorId: i.by });
  }

  reject(reason: string, by: string, now: Date): void {
    this.assertPending();
    Object.assign(this.props, { status: 'REJECTED', rejectionReason: reason.trim(), verifiedBy: by, verifiedAt: now, updatedAt: now });
    this.facts.push({ type: BillingEvents.PaymentRejected, payload: { paymentId: this.id, ownerId: this.ownerId, reason: this.props.rejectionReason }, actorId: by });
  }

  /** Le propriétaire retire sa déclaration (erreur de saisie) tant qu'elle n'est pas traitée. */
  cancel(by: string, now: Date): void {
    if (by !== this.ownerId) throw new ConflictError('Seul le propriétaire peut retirer sa déclaration');
    this.assertPending();
    Object.assign(this.props, { status: 'CANCELLED', updatedAt: now });
  }

  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  private assertPending() { if (this.props.status !== 'SUBMITTED') throw new PaymentNotPendingError(); }
}
