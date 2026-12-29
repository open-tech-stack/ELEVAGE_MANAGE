import { Injectable } from '@nestjs/common';
import type { Expense } from '../domain/expense.entity';
import type { Payroll } from '../domain/payroll.entity';
import type { Sale } from '../domain/sale.entity';
import { isoDay } from '../domain/day';
import { ExpenseView, PayrollView, SaleView } from './views';

@Injectable()
export class FinanceMapper {
  expense(e: Expense): ExpenseView {
    const s = e.snapshot;
    return { id: s.id, farmId: s.farmId, batchId: s.batchId, category: s.category, label: s.label, amount: s.amount, spentOn: isoDay(s.spentOn), note: s.note, recordedBy: s.recordedBy, status: s.status, paid: s.paid, validatedBy: s.validatedBy, createdAt: s.createdAt.toISOString() };
  }
  sale(x: Sale): SaleView {
    const s = x.snapshot;
    return { id: s.id, farmId: s.farmId, batchId: s.batchId, kind: s.kind, label: s.label, quantity: s.quantity, unitPrice: s.unitPrice, total: s.total, buyerName: s.buyerName, soldOn: isoDay(s.soldOn), note: s.note, recordedBy: s.recordedBy, createdAt: s.createdAt.toISOString() };
  }
  payroll(p: Payroll): PayrollView {
    const s = p.snapshot;
    return { id: s.id, farmId: s.farmId, memberUserId: s.memberUserId, memberName: s.memberName, month: s.month, amount: s.amount, salary: s.salary, advance: s.advance, bonus: s.bonus, status: s.status, paidOn: s.paidOn ? isoDay(s.paidOn) : null, note: s.note, createdAt: s.createdAt.toISOString() };
  }
}
