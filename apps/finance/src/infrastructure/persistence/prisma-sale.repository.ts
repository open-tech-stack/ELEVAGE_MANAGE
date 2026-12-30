import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { Page, SaleKind } from '@elevage/contracts';
import { PageRequest, Period, SaleFilter, SaleRepository } from '../../domain/ports/ports';
import { Sale } from '../../domain/sale.entity';
import type { Sale as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

const toDomain = (r: Row): Sale => Sale.restore({
  id: r.id, farmId: r.farmId, ownerId: r.ownerId, batchId: r.batchId, kind: r.kind as SaleKind, label: r.label, quantity: r.quantity, unitPrice: r.unitPrice, total: r.total, buyerName: r.buyerName,
  soldOn: r.soldOn, note: r.note, recordedBy: r.recordedBy, createdAt: r.createdAt, updatedAt: r.updatedAt,
});

@Injectable()
export class PrismaSaleRepository extends SaleRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string): Promise<Sale | null> { const r = await this.prisma.sale.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async search(f: SaleFilter, page: PageRequest): Promise<Page<Sale>> {
    const when = { ...(f.from && { gte: f.from }), ...(f.to && { lte: f.to }) };
    const where = { farmId: f.farmId, ...(f.kind && { kind: f.kind }), ...(f.batchId && { batchId: f.batchId }), ...(Object.keys(when).length && { soldOn: when }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.sale.count({ where }),
      this.prisma.sale.findMany({ where, orderBy: [{ soldOn: 'desc' }, { createdAt: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async save(s: Sale): Promise<void> {
    const { id, ...rest } = { ...s.snapshot };
    const events = this.outbox.rows(s.pullFacts());
    await this.prisma.$transaction([this.prisma.sale.upsert({ where: { id }, create: { id, ...rest }, update: rest }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async delete(s: Sale): Promise<void> {
    const events = this.outbox.rows(s.pullFacts());
    await this.prisma.$transaction([this.prisma.sale.delete({ where: { id: s.id } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async totals(farmId: string, p: Period): Promise<{ total: number; count: number; byBatch: Array<{ batchId: string | null; total: number }> }> {
    const where = { farmId, soldOn: { gte: p.from, lte: p.to } };
    const [all, batch] = await Promise.all([this.prisma.sale.aggregate({ where, _sum: { total: true }, _count: true }), this.prisma.sale.groupBy({ by: ['batchId'], where, _sum: { total: true } })]);
    return { total: all._sum.total ?? 0, count: all._count, byBatch: batch.map((b) => ({ batchId: b.batchId, total: b._sum.total ?? 0 })) };
  }
  async soldAnimalsByBatch(farmId: string): Promise<Array<{ batchId: string; quantity: number }>> {
    const rows = await this.prisma.sale.groupBy({ by: ['batchId'], where: { farmId, kind: 'ANIMALS', batchId: { not: null } }, _sum: { quantity: true } });
    return rows.map((r) => ({ batchId: r.batchId as string, quantity: r._sum.quantity ?? 0 }));
  }
  async deleteByFarm(farmId: string): Promise<number> { return (await this.prisma.sale.deleteMany({ where: { farmId } })).count; }
  async detachBatch(batchId: string): Promise<number> { return (await this.prisma.sale.updateMany({ where: { batchId }, data: { batchId: null } })).count; }
}
