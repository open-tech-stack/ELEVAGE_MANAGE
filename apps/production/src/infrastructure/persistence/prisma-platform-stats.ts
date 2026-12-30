import { Injectable } from '@nestjs/common';
import { FarmProductionStats, PlatformStatsReader } from '../../domain/ports/platform-stats';
import { PrismaService } from '../prisma/prisma.service';
const LOW_STOCK_DAYS = 7;

@Injectable()
export class PrismaPlatformStatsReader extends PlatformStatsReader {
  constructor(private readonly prisma: PrismaService) { super(); }
  async perFarm(): Promise<FarmProductionStats[]> {
    const items = await this.prisma.stockItem.findMany({ where: { dailyUse: { gt: 0 } }, select: { farmId: true, qty: true, dailyUse: true } });
    const low = new Map<string, number>();
    for (const i of items) if (i.qty / i.dailyUse < LOW_STOCK_DAYS) low.set(i.farmId, (low.get(i.farmId) ?? 0) + 1);
    return [...low].map(([farmId, lowStock]) => ({ farmId, lowStock }));
  }
}
