import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { BatchEventType, Page } from '@elevage/contracts';
import { BatchEvent } from '../../domain/batch-event.entity';
import { BatchEventFilter, BatchEventRepository, BatchFigures, PageRequest, StockMovePlan } from '../../domain/ports/ports';
import type { BatchEvent as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';
import { PrismaStockRepository } from './prisma-stock.repository';

const toDomain = (r: Row): BatchEvent => BatchEvent.restore({
  id: r.id, farmId: r.farmId, ownerId: r.ownerId, batchId: r.batchId, type: r.type as BatchEventType, count: r.count, kg: r.kg, avgWeightG: r.avgWeightG, sampleSize: r.sampleSize,
  temp: r.temp, ph: r.ph, o2: r.o2, stockItemId: r.stockItemId, note: r.note, occurredOn: r.occurredOn, occurredAt: r.occurredAt, recordedBy: r.recordedBy, createdAt: r.createdAt,
});

@Injectable()
export class PrismaBatchEventRepository extends BatchEventRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter, private readonly stock: PrismaStockRepository) { super(); }

  async find(id: string): Promise<BatchEvent | null> { const r = await this.prisma.batchEvent.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async search(f: BatchEventFilter, page: PageRequest): Promise<Page<BatchEvent>> {
    const when = { ...(f.from && { gte: f.from }), ...(f.to && { lte: f.to }) };
    const where = { farmId: f.farmId, ...(f.batchId && { batchId: f.batchId }), ...(f.type && { type: f.type }), ...(Object.keys(when).length && { occurredOn: when }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.batchEvent.count({ where }),
      this.prisma.batchEvent.findMany({ where, orderBy: [{ occurredOn: 'desc' }, { occurredAt: 'desc' }, { createdAt: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }

  /** La ligne et la sortie de stock sont écrites ensemble : si le stock est insuffisant, rien n'est enregistré. */
  async save(e: BatchEvent, stock?: StockMovePlan): Promise<void> {
    const events = this.outbox.rows(e.pullFacts());
    await this.prisma.$transaction(async (tx) => {
      await tx.batchEvent.create({ data: { ...e.snapshot } });
      if (stock) await this.stock.applyMoveIn(tx, stock);
      if (events.length) await tx.outboxEvent.createMany({ data: events });
    });
  }

  async delete(e: BatchEvent, restock?: StockMovePlan): Promise<void> {
    const events = this.outbox.rows(e.pullFacts());
    await this.prisma.$transaction(async (tx) => {
      await tx.stockMove.updateMany({ where: { batchEventId: e.id }, data: { batchEventId: null } });
      await tx.batchEvent.delete({ where: { id: e.id } });
      if (restock) await this.stock.applyMoveIn(tx, restock);
      if (events.length) await tx.outboxEvent.createMany({ data: events });
    });
  }

  async figures(batchId: string): Promise<BatchFigures> {
    const [feed, adds, losses, weighings, water] = await Promise.all([
      this.prisma.batchEvent.aggregate({ where: { batchId, type: 'FEEDING' }, _sum: { kg: true }, _count: true }),
      this.prisma.batchEvent.aggregate({ where: { batchId, type: 'ADD' }, _sum: { count: true } }),
      this.prisma.batchEvent.aggregate({ where: { batchId, type: 'LOSS' }, _sum: { count: true } }),
      this.prisma.batchEvent.findMany({ where: { batchId, type: 'WEIGHING' }, orderBy: [{ occurredOn: 'asc' }, { occurredAt: 'asc' }], take: 200 }),
      this.prisma.batchEvent.findFirst({ where: { batchId, type: 'WATER' }, orderBy: [{ occurredOn: 'desc' }, { occurredAt: 'desc' }] }),
    ]);
    return {
      feedKg: Math.round((feed._sum.kg ?? 0) * 1000) / 1000, feedingsCount: feed._count, added: adds._sum.count ?? 0, lost: losses._sum.count ?? 0,
      weighings: weighings.map((w) => ({ on: w.occurredOn, avgWeightG: w.avgWeightG ?? 0, sampleSize: w.sampleSize })),
      lastWater: water ? { on: water.occurredOn, temp: water.temp, ph: water.ph, o2: water.o2 } : null,
    };
  }
  async deleteByFarm(farmId: string): Promise<number> { return (await this.prisma.batchEvent.deleteMany({ where: { farmId } })).count; }
  async deleteByBatch(batchId: string): Promise<number> { return (await this.prisma.batchEvent.deleteMany({ where: { batchId } })).count; }
}
