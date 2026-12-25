import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { CareKind, Page } from '@elevage/contracts';
import { Care } from '../../domain/care.entity';
import { CareFilter, CareRepository, PageRequest } from '../../domain/ports/ports';
import type { Care as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

const toDomain = (r: Row): Care => Care.restore({
  id: r.id, farmId: r.farmId, ownerId: r.ownerId, batchId: r.batchId, incidentId: r.incidentId, kind: r.kind as CareKind, productName: r.productName, administeredOn: r.administeredOn,
  withdrawalDays: r.withdrawalDays, withdrawalEndsOn: r.withdrawalEndsOn, nextDueOn: r.nextDueOn, followUpOpen: r.followUpOpen, note: r.note, recordedBy: r.recordedBy, createdAt: r.createdAt,
});

@Injectable()
export class PrismaCareRepository extends CareRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string): Promise<Care | null> { const r = await this.prisma.care.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async search(f: CareFilter, page: PageRequest): Promise<Page<Care>> {
    const when = { ...(f.from && { gte: f.from }), ...(f.to && { lte: f.to }) };
    const where = { farmId: f.farmId, ...(f.batchId && { batchId: f.batchId }), ...(f.kind && { kind: f.kind }), ...(Object.keys(when).length && { administeredOn: when }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.care.count({ where }),
      this.prisma.care.findMany({ where, orderBy: [{ administeredOn: 'desc' }, { createdAt: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async activeWithdrawals(farmId: string, today: Date): Promise<Care[]> {
    return (await this.prisma.care.findMany({ where: { farmId, withdrawalEndsOn: { gte: today } }, orderBy: { withdrawalEndsOn: 'asc' } })).map(toDomain);
  }
  async followUpsDue(farmId: string, until: Date): Promise<Care[]> {
    return (await this.prisma.care.findMany({ where: { farmId, followUpOpen: true, nextDueOn: { lte: until } }, orderBy: { nextDueOn: 'asc' } })).map(toDomain);
  }
  async closeFollowUps(farmId: string, batchId: string | null, productName: string): Promise<number> {
    return (await this.prisma.care.updateMany({ where: { farmId, batchId, followUpOpen: true, productName: { equals: productName, mode: 'insensitive' } }, data: { followUpOpen: false } })).count;
  }
  async save(c: Care): Promise<void> {
    const events = this.outbox.rows(c.pullFacts());
    await this.prisma.$transaction([this.prisma.care.create({ data: { ...c.snapshot } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async delete(c: Care): Promise<void> {
    const events = this.outbox.rows(c.pullFacts());
    await this.prisma.$transaction([this.prisma.care.delete({ where: { id: c.id } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async deleteByFarm(farmId: string): Promise<number> { return (await this.prisma.care.deleteMany({ where: { farmId } })).count; }
  async deleteByBatch(batchId: string): Promise<number> { return (await this.prisma.care.deleteMany({ where: { batchId } })).count; }
}
