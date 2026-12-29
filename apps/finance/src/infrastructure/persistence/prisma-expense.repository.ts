import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { ExpenseCategory, ExpenseStatus, Page } from '@elevage/contracts';
import { Expense } from '../../domain/expense.entity';
import { CategoryTotal, ExpenseFilter, ExpenseRepository, PageRequest, Period } from '../../domain/ports/ports';
import type { Expense as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

const toDomain = (r: Row): Expense => Expense.restore({
  id: r.id, farmId: r.farmId, ownerId: r.ownerId, batchId: r.batchId, category: r.category as ExpenseCategory, label: r.label, amount: r.amount, spentOn: r.spentOn, note: r.note, recordedBy: r.recordedBy, status: r.status as ExpenseStatus, paid: r.paid, validatedBy: r.validatedBy, createdAt: r.createdAt, updatedAt: r.updatedAt,
});

@Injectable()
export class PrismaExpenseRepository extends ExpenseRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string): Promise<Expense | null> { const r = await this.prisma.expense.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async search(f: ExpenseFilter, page: PageRequest): Promise<Page<Expense>> {
    const when = { ...(f.from && { gte: f.from }), ...(f.to && { lte: f.to }) };
    const where = { farmId: f.farmId, ...(f.status && { status: f.status }), ...(f.recordedBy && { recordedBy: f.recordedBy }), ...(f.category && { category: f.category }), ...(f.batchId && { batchId: f.batchId }), ...(Object.keys(when).length && { spentOn: when }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.expense.count({ where }),
      this.prisma.expense.findMany({ where, orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async save(e: Expense): Promise<void> {
    const { id, ...rest } = { ...e.snapshot };
    const events = this.outbox.rows(e.pullFacts());
    await this.prisma.$transaction([this.prisma.expense.upsert({ where: { id }, create: { id, ...rest }, update: rest }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async delete(e: Expense): Promise<void> {
    const events = this.outbox.rows(e.pullFacts());
    await this.prisma.$transaction([this.prisma.expense.delete({ where: { id: e.id } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async totals(farmId: string, p: Period): Promise<{ byCategory: CategoryTotal[]; byBatch: Array<{ batchId: string | null; total: number }> }> {
    const where = { farmId, status: 'VALIDATED', spentOn: { gte: p.from, lte: p.to } };
    const [cat, batch] = await Promise.all([
      this.prisma.expense.groupBy({ by: ['category'], where, _sum: { amount: true } }),
      this.prisma.expense.groupBy({ by: ['batchId'], where, _sum: { amount: true } }),
    ]);
    return { byCategory: cat.map((c) => ({ category: c.category, total: c._sum.amount ?? 0 })), byBatch: batch.map((b) => ({ batchId: b.batchId, total: b._sum.amount ?? 0 })) };
  }
  async deleteByFarm(farmId: string): Promise<number> { return (await this.prisma.expense.deleteMany({ where: { farmId } })).count; }
  async detachBatch(batchId: string): Promise<number> { return (await this.prisma.expense.updateMany({ where: { batchId }, data: { batchId: null } })).count; }
}
