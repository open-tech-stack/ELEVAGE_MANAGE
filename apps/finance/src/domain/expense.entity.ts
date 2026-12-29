import { ExpenseCategory, ExpenseStatus, FinanceEvents } from '@elevage/contracts';
import { assertNotFuture } from './day';
import type { DomainFact } from './domain-fact';
import { ValidationError } from '@elevage/common';
import { ExpenseNotPendingError } from './errors';
import { amount, optionalText, text } from './money';

export interface ExpenseProps {
  id: string; farmId: string; ownerId: string; batchId: string | null; category: ExpenseCategory; label: string; amount: number; spentOn: Date; note: string | null; recordedBy: string; status: ExpenseStatus; paid: number; validatedBy: string | null; createdAt: Date; updatedAt: Date;
}
export interface NewExpense { id: string; farmId: string; ownerId: string; batchId?: string | null; category: ExpenseCategory; label: string; amount: number; spentOn: Date; note?: string | null; recordedBy: string; /** Un superviseur propose : la dépense attend le propriétaire. */ proposed?: boolean; paid?: number; now: Date }

export class Expense {
  private facts: DomainFact[] = [];
  private constructor(private props: ExpenseProps) {}
  static restore(p: ExpenseProps): Expense { return new Expense({ ...p }); }

  static create(i: NewExpense): Expense {
    assertNotFuture(i.spentOn, i.now, 'La date de la dépense');
    const total = amount(i.amount, 'Montant');
    const paid = i.paid ?? total;
    if (!Number.isInteger(paid) || paid < 0 || paid > total) throw new ValidationError('Montant payé : entre 0 et le montant de la dépense');
    const e = new Expense({
      id: i.id, farmId: i.farmId, ownerId: i.ownerId, batchId: i.batchId ?? null, category: i.category, label: text(i.label, 2, 120, 'Libellé'), amount: total,
      spentOn: i.spentOn, note: optionalText(i.note, 500, 'Note'), recordedBy: i.recordedBy, status: i.proposed ? 'PENDING' : 'VALIDATED', paid, validatedBy: i.proposed ? null : i.recordedBy, createdAt: i.now, updatedAt: i.now,
    });
    e.facts.push({ type: i.proposed ? FinanceEvents.ExpenseSubmitted : FinanceEvents.ExpenseRecorded, payload: e.eventPayload(), actorId: i.recordedBy });
    return e;
  }

  get id() { return this.props.id; }
  get snapshot(): Readonly<ExpenseProps> { return this.props; }

  update(c: { category?: ExpenseCategory; label?: string; amount?: number; spentOn?: Date; note?: string | null; batchId?: string | null; paid?: number }, now: Date): void {
    if (c.category) this.props.category = c.category;
    if (c.label !== undefined) this.props.label = text(c.label, 2, 120, 'Libellé');
    if (c.amount !== undefined) this.props.amount = amount(c.amount, 'Montant');
    if (c.spentOn) { assertNotFuture(c.spentOn, now, 'La date de la dépense'); this.props.spentOn = c.spentOn; }
    if (c.note !== undefined) this.props.note = optionalText(c.note, 500, 'Note');
    if (c.batchId !== undefined) this.props.batchId = c.batchId;
    if (c.paid !== undefined) this.props.paid = c.paid;
    if (!Number.isInteger(this.props.paid) || this.props.paid < 0 || this.props.paid > this.props.amount) throw new ValidationError('Montant payé : entre 0 et le montant de la dépense');
    this.props.updatedAt = now;
  }
  /** Le propriétaire tranche une dépense proposée par un superviseur. */
  review(decision: 'approve' | 'reject', by: string, now: Date): void {
    if (this.props.status !== 'PENDING') throw new ExpenseNotPendingError();
    this.props.status = decision === 'approve' ? 'VALIDATED' : 'REJECTED'; this.props.validatedBy = by; this.props.updatedAt = now;
    this.facts.push({ type: FinanceEvents.ExpenseReviewed, payload: { ...this.eventPayload(), decision, recordedBy: this.props.recordedBy }, actorId: by });
  }
  markDeleted(by: string): void { this.facts.push({ type: FinanceEvents.ExpenseDeleted, payload: this.eventPayload(), actorId: by }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  /** Aucun montant dans les événements. */
  private eventPayload(): Record<string, unknown> { const p = this.props; return { expenseId: p.id, farmId: p.farmId, ownerId: p.ownerId, batchId: p.batchId, category: p.category, spentOn: p.spentOn.toISOString().slice(0, 10) }; }
}
