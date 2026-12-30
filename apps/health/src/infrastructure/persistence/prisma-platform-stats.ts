import { Injectable } from '@nestjs/common';
import { FarmHealthStats, PlatformStatsReader } from '../../domain/ports/platform-stats';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaPlatformStatsReader extends PlatformStatsReader {
  constructor(private readonly prisma: PrismaService) { super(); }
  async perFarm(): Promise<FarmHealthStats[]> {
    const open = await this.prisma.incident.groupBy({ by: ['farmId'], where: { status: { not: 'RESOLVED' } }, _count: { _all: true } });
    return open.map((o) => ({ farmId: o.farmId, openIncidents: o._count._all }));
  }
}
