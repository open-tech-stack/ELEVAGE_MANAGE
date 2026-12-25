import { FinanceEvents, PayrollStatus } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { assertNotFuture } from './day';
import type { DomainFact } from './domain-fact';
import { PayrollNotPendingError } from './errors';
import { amount, optionalText } from './money';

export interface PayrollProps {
  id: string; farmId: string; ownerId: string; memberUserId: string; memberName: string; month: string; amount: number; status: PayrollStatus; paidOn: Date | null; note: string | null; createdAt: Date; updatedAt: Date;
}
export interface NewPayroll { id: string; farmId: string; ownerId: string; memberUserId: string; memberName: string; month: string; amount: number; note?: string | null; now: Date }

export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Salaire d'un membre pour un mois : à payer, puis payé. Seule la paie payée compte comme dépense. */
export class Payroll {
  private facts: DomainFact[] = [];
  private constructor(private props: PayrollProps) {}
  static restore(p: PayrollProps): Payroll { return new Payroll({ ...p }); }

  static create(i: NewPayroll): Payroll {
    if (!MONTH.test(i.month)) throw new ValidationError('Mois invalide (AAAA-MM)');
    return new Payroll({ id: i.id, farmId: i.farmId, ownerId: i.ownerId, memberUserId: i.memberUserId, memberName: i.memberName, month: i.month, amount: amount(i.amount, 'Montant'), status: 'PENDING', paidOn: null, note: optionalText(i.note, 300, 'Note'), createdAt: i.now, updatedAt: i.now });
  }

  get id() { return this.props.id; }
  get snapshot(): Readonly<PayrollProps> { return this.props; }

  pay(on: Date, now: Date, by: string): void {
    if (this.props.status !== 'PENDING') throw new PayrollNotPendingError();
    assertNotFuture(on, now, 'La date de paiement');
    this.props.status = 'PAID'; this.props.paidOn = on; this.props.updatedAt = now;
    this.facts.push({ type: FinanceEvents.PayrollPaid, payload: { payrollId: this.props.id, farmId: this.props.farmId, ownerId: this.props.ownerId, memberUserId: this.props.memberUserId, month: this.props.month }, actorId: by });
  }
  assertDeletable(): void { if (this.props.status !== 'PENDING') throw new PayrollNotPendingError(); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
}
