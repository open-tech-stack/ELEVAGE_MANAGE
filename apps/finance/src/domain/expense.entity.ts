import { ExpenseCategory, FinanceEvents } from '@elevage/contracts';
import { assertNotFuture } from './day';
import type { DomainFact } from './domain-fact';
import { amount, optionalText, text } from './money';

export interface ExpenseProps {
  id: string; farmId: string; ownerId: string; batchId: string | null; category: ExpenseCategory; label: string; amount: number; spentOn: Date; note: string | null; recordedBy: string; createdAt: Date; updatedAt: Date;
}
export interface NewExpense { id: string; farmId: string; ownerId: string; batchId?: string | null; category: ExpenseCategory; label: string; amount: number; spentOn: Date; note?: string | null; recordedBy: string; now: Date }

export class Expense {
  private facts: DomainFact[] = [];
  private constructor(private props: ExpenseProps) {}
  static restore(p: ExpenseProps): Expense { return new Expense({ ...p }); }

  static create(i: NewExpense): Expense {
    assertNotFuture(i.spentOn, i.now, 'La date de la dépense');
    const e = new Expense({
      id: i.id, farmId: i.farmId, ownerId: i.ownerId, batchId: i.batchId ?? null, category: i.category, label: text(i.label, 2, 120, 'Libellé'), amount: amount(i.amount, 'Montant'),
      spentOn: i.spentOn, note: optionalText(i.note, 500, 'Note'), recordedBy: i.recordedBy, createdAt: i.now, updatedAt: i.now,
    });
    e.facts.push({ type: FinanceEvents.ExpenseRecorded, payload: e.eventPayload(), actorId: i.recordedBy });
    return e;
  }

  get id() { return this.props.id; }
  get snapshot(): Readonly<ExpenseProps> { return this.props; }

  update(c: { category?: ExpenseCategory; label?: string; amount?: number; spentOn?: Date; note?: string | null; batchId?: string | null }, now: Date): void {
    if (c.category) this.props.category = c.category;
    if (c.label !== undefined) this.props.label = text(c.label, 2, 120, 'Libellé');
    if (c.amount !== undefined) this.props.amount = amount(c.amount, 'Montant');
    if (c.spentOn) { assertNotFuture(c.spentOn, now, 'La date de la dépense'); this.props.spentOn = c.spentOn; }
    if (c.note !== undefined) this.props.note = optionalText(c.note, 500, 'Note');
    if (c.batchId !== undefined) this.props.batchId = c.batchId;
    this.props.updatedAt = now;
  }
  markDeleted(by: string): void { this.facts.push({ type: FinanceEvents.ExpenseDeleted, payload: this.eventPayload(), actorId: by }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  /** Aucun montant dans les événements. */
  private eventPayload(): Record<string, unknown> { const p = this.props; return { expenseId: p.id, farmId: p.farmId, ownerId: p.ownerId, batchId: p.batchId, category: p.category, spentOn: p.spentOn.toISOString().slice(0, 10) }; }
}
