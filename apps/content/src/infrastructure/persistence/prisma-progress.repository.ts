import { Injectable } from '@nestjs/common';
import { ProgressRepository, ProgressRow } from '../../domain/ports/ports';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaProgressRepository extends ProgressRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  async mine(userId: string): Promise<ProgressRow[]> {
    return (await this.prisma.guideProgress.findMany({ where: { userId }, orderBy: { readAt: 'asc' } })).map((r) => ({ guideId: r.guideId, score: r.score, readAt: r.readAt }));
  }
  async record(userId: string, guideId: string, score: number | undefined, now: Date): Promise<ProgressRow> {
    const prev = await this.prisma.guideProgress.findUnique({ where: { userId_guideId: { userId, guideId } } });
    const best = score === undefined ? (prev?.score ?? null) : Math.max(prev?.score ?? 0, score);
    const r = await this.prisma.guideProgress.upsert({ where: { userId_guideId: { userId, guideId } }, create: { userId, guideId, score: best, readAt: now }, update: { score: best } });
    return { guideId: r.guideId, score: r.score, readAt: r.readAt };
  }
}
