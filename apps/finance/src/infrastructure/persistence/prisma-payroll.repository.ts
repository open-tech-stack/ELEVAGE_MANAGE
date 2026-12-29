import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { Page, PayrollStatus } from '@elevage/contracts';
import { Payroll } from '../../domain/payroll.entity';
import { PageRequest, PayrollFilter, PayrollRepository, Period } from '../../domain/ports/ports';
import type { Payroll as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

const toDomain = (r: Row): Payroll => Payroll.restore({
  id: r.id, farmId: r.farmId, ownerId: r.ownerId, memberUserId: r.memberUserId, memberName: r.memberName, month: r.month, amount: r.amount, salary: r.salary, advance: r.advance, bonus: r.bonus, status: r.status as PayrollStatus, paidOn: r.paidOn, note: r.note, createdAt: r.createdAt, updatedAt: r.updatedAt,
});

@Injectable()
export class PrismaPayrollRepository extends PayrollRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string): Promise<Payroll | null> { const r = await this.prisma.payroll.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async search(f: PayrollFilter, page: PageRequest): Promise<Page<Payroll>> {
    const where = { farmId: f.farmId, ...(f.month && { month: f.month }), ...(f.status && { status: f.status }), ...(f.memberUserId && { memberUserId: f.memberUserId }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.payroll.count({ where }),
      this.prisma.payroll.findMany({ where, orderBy: [{ month: 'desc' }, { memberName: 'asc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async existingForMonth(farmId: string, month: string, userIds: string[]): Promise<Payroll[]> {
    return (await this.prisma.payroll.findMany({ where: { farmId, month, memberUserId: { in: userIds } } })).map(toDomain);
  }
  async saveAll(rows: Payroll[]): Promise<void> { await this.prisma.payroll.createMany({ data: rows.map((r) => ({ ...r.snapshot })) }); }
  async save(p: Payroll): Promise<void> {
    const { id, ...rest } = { ...p.snapshot };
    const events = this.outbox.rows(p.pullFacts());
    await this.prisma.$transaction([this.prisma.payroll.upsert({ where: { id }, create: { id, ...rest }, update: rest }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async delete(p: Payroll): Promise<void> { await this.prisma.payroll.delete({ where: { id: p.id } }); }
  async paidTotal(farmId: string, p: Period): Promise<number> {
    return (await this.prisma.payroll.aggregate({ where: { farmId, status: 'PAID', paidOn: { gte: p.from, lte: p.to } }, _sum: { amount: true } }))._sum.amount ?? 0;
  }
  async deleteByFarm(farmId: string): Promise<number> { return (await this.prisma.payroll.deleteMany({ where: { farmId } })).count; }
}
