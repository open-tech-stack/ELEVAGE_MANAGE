import { FinanceEvents, PayrollStatus } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { assertNotFuture } from './day';
import type { DomainFact } from './domain-fact';
import { PayrollNotPendingError } from './errors';
import { amount, optionalText } from './money';

export interface PayrollProps {
  id: string; farmId: string; ownerId: string; memberUserId: string; memberName: string; month: string; /** Net à payer */ amount: number; salary: number; advance: number; bonus: number; status: PayrollStatus; paidOn: Date | null; note: string | null; createdAt: Date; updatedAt: Date;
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
    return new Payroll({ id: i.id, farmId: i.farmId, ownerId: i.ownerId, memberUserId: i.memberUserId, memberName: i.memberName, month: i.month, amount: amount(i.amount, 'Montant'), salary: i.amount, advance: 0, bonus: 0, status: 'PENDING', paidOn: null, note: optionalText(i.note, 300, 'Note'), createdAt: i.now, updatedAt: i.now });
  }

  get id() { return this.props.id; }
  get snapshot(): Readonly<PayrollProps> { return this.props; }

  /** Avance déjà versée et prime : le net à payer est recalculé. */
  adjust(c: { advance?: number; bonus?: number }, now: Date): void {
    if (this.props.status !== 'PENDING') throw new PayrollNotPendingError();
    const advance = c.advance ?? this.props.advance; const bonus = c.bonus ?? this.props.bonus;
    amount(advance, 'Avance', { min: 0 }); amount(bonus, 'Prime', { min: 0 });
    const net = this.props.salary + bonus - advance;
    if (net < 0) throw new ValidationError('L\u2019avance dépasse le salaire et la prime');
    this.props.advance = advance; this.props.bonus = bonus; this.props.amount = net; this.props.updatedAt = now;
  }
  pay(on: Date, now: Date, by: string): void {
    if (this.props.status !== 'PENDING') throw new PayrollNotPendingError();
    assertNotFuture(on, now, 'La date de paiement');
    this.props.status = 'PAID'; this.props.paidOn = on; this.props.updatedAt = now;
    this.facts.push({ type: FinanceEvents.PayrollPaid, payload: { payrollId: this.props.id, farmId: this.props.farmId, ownerId: this.props.ownerId, memberUserId: this.props.memberUserId, month: this.props.month }, actorId: by });
  }
  assertDeletable(): void { if (this.props.status !== 'PENDING') throw new PayrollNotPendingError(); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
}
