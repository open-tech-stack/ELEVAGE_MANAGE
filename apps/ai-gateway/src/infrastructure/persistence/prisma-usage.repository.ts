import { Injectable } from '@nestjs/common';
import { UsageRepository } from '../../domain/ports/ports';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaUsageRepository extends UsageRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  private get table(): string { return `"${this.prisma.schema.replace(/"/g, '')}"."ai_usage"`; }

  /** Une seule instruction : crée la ligne ou ajoute 1 tant que le plafond n'est pas atteint. Aucune ligne renvoyée = refusé. */
  async reserve(ownerId: string, period: string, limit: number): Promise<{ ok: boolean; used: number }> {
    const t = this.table;
    const rows = await this.prisma.$queryRawUnsafe<Array<{ count: number }>>(
      `INSERT INTO ${t} ("ownerId", "period", "count", "updatedAt") SELECT $1::uuid, $2, 1, now() WHERE $3::int > 0
       ON CONFLICT ("ownerId", "period") DO UPDATE SET "count" = ${t}."count" + 1, "updatedAt" = now() WHERE ${t}."count" < $3::int
       RETURNING "count"`, ownerId, period, limit);
    if (rows.length > 0) return { ok: true, used: rows[0].count };
    return { ok: false, used: await this.used(ownerId, period) };
  }
  async release(ownerId: string, period: string): Promise<void> {
    await this.prisma.$executeRawUnsafe(`UPDATE ${this.table} SET "count" = GREATEST("count" - 1, 0), "updatedAt" = now() WHERE "ownerId" = $1::uuid AND "period" = $2`, ownerId, period);
  }
  async used(ownerId: string, period: string): Promise<number> {
    return (await this.prisma.aiUsage.findUnique({ where: { ownerId_period: { ownerId, period } } }))?.count ?? 0;
  }
}
