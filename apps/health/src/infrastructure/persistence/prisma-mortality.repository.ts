import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { MortalityCause, Page } from '@elevage/contracts';
import { Mortality } from '../../domain/mortality.entity';
import { BatchLosses, MortalityFilter, MortalityRepository, PageRequest } from '../../domain/ports/ports';
import type { Mortality as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

const toDomain = (r: Row): Mortality => Mortality.restore({
  id: r.id, farmId: r.farmId, ownerId: r.ownerId, batchId: r.batchId, count: r.count, cause: r.cause as MortalityCause, occurredOn: r.occurredOn, note: r.note, incidentId: r.incidentId, recordedBy: r.recordedBy, createdAt: r.createdAt,
});

@Injectable()
export class PrismaMortalityRepository extends MortalityRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string): Promise<Mortality | null> { const r = await this.prisma.mortality.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async search(f: MortalityFilter, page: PageRequest): Promise<Page<Mortality>> {
    const when = { ...(f.from && { gte: f.from }), ...(f.to && { lte: f.to }) };
    const where = { farmId: f.farmId, ...(f.batchId && { batchId: f.batchId }), ...(f.cause && { cause: f.cause }), ...(Object.keys(when).length && { occurredOn: when }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.mortality.count({ where }),
      this.prisma.mortality.findMany({ where, orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async totalForBatch(batchId: string): Promise<number> { return (await this.prisma.mortality.aggregate({ where: { batchId }, _sum: { count: true } }))._sum.count ?? 0; }

  async lossesByBatch(farmId: string, since: Date): Promise<BatchLosses[]> {
    const [all, recent] = await Promise.all([
      this.prisma.mortality.groupBy({ by: ['batchId'], where: { farmId }, _sum: { count: true } }),
      this.prisma.mortality.groupBy({ by: ['batchId'], where: { farmId, occurredOn: { gte: since } }, _sum: { count: true } }),
    ]);
    const last = new Map(recent.map((r) => [r.batchId, r._sum.count ?? 0]));
    return all.map((r) => ({ batchId: r.batchId, total: r._sum.count ?? 0, since: last.get(r.batchId) ?? 0 }));
  }
  async save(m: Mortality): Promise<void> {
    const events = this.outbox.rows(m.pullFacts());
    await this.prisma.$transaction([this.prisma.mortality.create({ data: { ...m.snapshot } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async delete(m: Mortality): Promise<void> {
    const events = this.outbox.rows(m.pullFacts());
    await this.prisma.$transaction([this.prisma.mortality.delete({ where: { id: m.id } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async deleteByFarm(farmId: string): Promise<number> { return (await this.prisma.mortality.deleteMany({ where: { farmId } })).count; }
  async deleteByBatch(batchId: string): Promise<number> { return (await this.prisma.mortality.deleteMany({ where: { batchId } })).count; }
}
