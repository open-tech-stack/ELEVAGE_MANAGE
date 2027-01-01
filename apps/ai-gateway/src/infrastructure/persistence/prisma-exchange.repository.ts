import { Injectable } from '@nestjs/common';
import { Exchange, ExchangeRepository } from '../../domain/ports/ports';
import { PrismaService } from '../prisma/prisma.service';

const view = (r: { id: string; farmId: string | null; question: string; answer: string; filtered: boolean; model: string; rating: number | null; createdAt: Date }): Exchange =>
  ({ id: r.id, farmId: r.farmId, question: r.question, answer: r.answer, filtered: r.filtered, model: r.model, rating: r.rating, createdAt: r.createdAt });

@Injectable()
export class PrismaExchangeRepository extends ExchangeRepository {
  constructor(private readonly prisma: PrismaService) { super(); }

  async add(e: Parameters<ExchangeRepository['add']>[0], keep: { max: number; since: Date }): Promise<Exchange> {
    const row = await this.prisma.aiExchange.create({ data: { userId: e.userId, farmId: e.farmId, question: e.question, answer: e.answer, filtered: e.filtered, model: e.model } });
    // Conservation bornée : on oublie ce qui dépasse 90 jours ou les 200 plus récents de cet auteur.
    await this.prisma.aiExchange.deleteMany({ where: { userId: e.userId, createdAt: { lt: keep.since } } });
    const old = await this.prisma.aiExchange.findMany({ where: { userId: e.userId }, orderBy: { createdAt: 'desc' }, skip: keep.max, select: { id: true } });
    if (old.length) await this.prisma.aiExchange.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    return view(row);
  }
  async list(userId: string, farmId: string | null, limit: number): Promise<Exchange[]> {
    const rows = await this.prisma.aiExchange.findMany({ where: { userId, farmId }, orderBy: { createdAt: 'desc' }, take: limit });
    return rows.reverse().map(view);
  }
  async rate(userId: string, id: string, rating: number | null): Promise<boolean> {
    const r = await this.prisma.aiExchange.updateMany({ where: { id, userId }, data: { rating } });
    return r.count > 0;
  }
  async ratingCounts(): Promise<{ up: number; down: number; total: number }> {
    const [up, down, total] = await Promise.all([this.prisma.aiExchange.count({ where: { rating: 1 } }), this.prisma.aiExchange.count({ where: { rating: -1 } }), this.prisma.aiExchange.count()]);
    return { up, down, total };
  }
  async clear(userId: string, farmId: string | null): Promise<number> {
    return (await this.prisma.aiExchange.deleteMany({ where: { userId, farmId } })).count;
  }
}
