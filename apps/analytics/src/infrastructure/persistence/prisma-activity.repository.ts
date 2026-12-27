import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { Page } from '@elevage/contracts';
import type { ActivityRecord } from '../../domain/activity';
import { ActivityRepository, AuditFilter, AuditRow, CountQuery, DayTypeCount, PageRequest, Period, TypeCount } from '../../domain/ports/ports';
import { PrismaService } from '../prisma/prisma.service';

const dayOf = (d: Date): Date => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const notPrefixes = (ex: readonly string[] = []) => ex.map((p) => ({ type: { not: { startsWith: p } } }));

@Injectable()
export class PrismaActivityRepository extends ActivityRepository {
  constructor(private readonly prisma: PrismaService) { super(); }

  async record(r: ActivityRecord, id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.auditEntry.createMany({ data: [{ id, eventId: r.eventId, type: r.type, actorId: r.actorId, farmId: r.farmId, refs: r.refs, occurredAt: r.occurredAt }], skipDuplicates: true });
      if (created.count === 0) return false;
      const day = dayOf(r.occurredAt);
      await tx.dailyCount.upsert({ where: { day_type: { day, type: r.type } }, create: { day, type: r.type, count: 1 }, update: { count: { increment: 1 } } });
      if (r.farmId) await tx.farmDailyCount.upsert({ where: { farmId_day_type: { farmId: r.farmId, day, type: r.type } }, create: { farmId: r.farmId, day, type: r.type, count: 1 }, update: { count: { increment: 1 } } });
      return true;
    });
  }

  private async rows(q: CountQuery): Promise<DayTypeCount[]> {
    const base = { day: { gte: dayOf(q.from), lte: dayOf(q.to) }, ...(q.type && { type: q.type }), ...(q.excludePrefixes?.length && { AND: notPrefixes(q.excludePrefixes) }) };
    const rows = q.farmId
      ? await this.prisma.farmDailyCount.findMany({ where: { ...base, farmId: q.farmId }, orderBy: [{ day: 'asc' }, { type: 'asc' }] })
      : await this.prisma.dailyCount.findMany({ where: base, orderBy: [{ day: 'asc' }, { type: 'asc' }] });
    return rows.map((r) => ({ day: r.day.toISOString().slice(0, 10), type: r.type, count: r.count }));
  }
  async daily(q: CountQuery): Promise<DayTypeCount[]> { return this.rows(q); }
  async totals(q: CountQuery): Promise<TypeCount[]> {
    const sums = new Map<string, number>();
    for (const r of await this.rows(q)) sums.set(r.type, (sums.get(r.type) ?? 0) + r.count);
    return [...sums].map(([type, count]) => ({ type, count })).sort((a, b) => a.type.localeCompare(b.type));
  }

  async activeActors(p: Period, excludePrefixes: readonly string[]): Promise<number> {
    const rows = await this.prisma.auditEntry.findMany({ where: { actorId: { not: null }, occurredAt: { gte: dayOf(p.from), lt: new Date(dayOf(p.to).getTime() + 86_400_000) }, AND: notPrefixes(excludePrefixes) }, distinct: ['actorId'], select: { actorId: true } });
    return rows.length;
  }

  async searchAudit(f: AuditFilter, page: PageRequest): Promise<Page<AuditRow>> {
    const where = {
      ...(f.type && { type: f.type }), ...(f.actorId && { actorId: f.actorId }), ...(f.farmId && { farmId: f.farmId }),
      ...((f.from || f.to) && { occurredAt: { ...(f.from && { gte: f.from }), ...(f.to && { lt: new Date(dayOf(f.to).getTime() + 86_400_000) }) } }),
      ...(f.excludePrefixes?.length && { AND: notPrefixes(f.excludePrefixes) }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditEntry.count({ where }),
      this.prisma.auditEntry.findMany({ where, orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map((r) => ({ id: r.id, eventId: r.eventId, type: r.type, actorId: r.actorId, farmId: r.farmId, refs: r.refs as Record<string, string>, occurredAt: r.occurredAt, recordedAt: r.recordedAt })), total, page);
  }
}
