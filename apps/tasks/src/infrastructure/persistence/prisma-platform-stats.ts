import { Injectable } from '@nestjs/common';
import { FarmTaskStats, PlatformStatsReader } from '../../domain/ports/platform-stats';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaPlatformStatsReader extends PlatformStatsReader {
  constructor(private readonly prisma: PrismaService) { super(); }
  async perFarm(now: Date): Promise<FarmTaskStats[]> {
    const since = new Date(now.getTime() - 7 * 86_400_000);
    const [total, done, last] = await Promise.all([
      this.prisma.task.groupBy({ by: ['farmId'], where: { dueAt: { gte: since, lte: now }, status: { not: 'CANCELLED' } }, _count: { _all: true } }),
      this.prisma.task.groupBy({ by: ['farmId'], where: { dueAt: { gte: since, lte: now }, status: 'DONE' }, _count: { _all: true } }),
      this.prisma.task.groupBy({ by: ['farmId'], _max: { updatedAt: true } }),
    ]);
    const m = new Map<string, FarmTaskStats>();
    const row = (id: string) => { let r = m.get(id); if (!r) { r = { farmId: id, tasksTotal: 0, tasksDone: 0, lastActivity: null }; m.set(id, r); } return r; };
    total.forEach((t) => { row(t.farmId).tasksTotal = t._count._all; });
    done.forEach((t) => { row(t.farmId).tasksDone = t._count._all; });
    last.forEach((t) => { row(t.farmId).lastActivity = t._max.updatedAt ? t._max.updatedAt.toISOString() : null; });
    return [...m.values()];
  }
}
