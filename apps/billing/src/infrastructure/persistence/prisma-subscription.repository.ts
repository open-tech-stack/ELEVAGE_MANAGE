import { Injectable } from '@nestjs/common';
import { IdGenerator, toPage } from '@elevage/common';
import type { Page } from '@elevage/contracts';
import { PageRequest, SubscriptionFilter, SubscriptionRepository, TxContext } from '../../domain/ports/repositories';
import { HistoryEntry, Subscription } from '../../domain/subscription.entity';
import type { Prisma, SubscriptionStatus } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionMapper } from './billing.persistence-mappers';
import { OutboxWriter } from './outbox-writer';
import type { Db } from './prisma-unit-of-work';

@Injectable()
export class PrismaSubscriptionRepository extends SubscriptionRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter, private readonly ids: IdGenerator) { super(); }
  private readonly idGen = () => this.ids.next();

  async findByOwner(ownerId: string): Promise<Subscription | null> {
    const r = await this.prisma.subscription.findUnique({ where: { ownerId } });
    return r ? SubscriptionMapper.toDomain(r, this.idGen) : null;
  }
  async history(subscriptionId: string, limit: number): Promise<HistoryEntry[]> {
    return (await this.prisma.subscriptionEvent.findMany({ where: { subscriptionId }, orderBy: { at: 'desc' }, take: limit })).map(SubscriptionMapper.history);
  }
  async search(filter: SubscriptionFilter, page: PageRequest): Promise<Page<Subscription>> {
    const now = new Date();
    const where: Prisma.SubscriptionWhereInput = { ...(filter.planId && { planId: filter.planId }) };
    // « EXPIRED » inclut les abonnements actifs dont la date de fin est passée, même avant le contrôle périodique.
    if (filter.status === 'EXPIRED') where.OR = [{ status: 'EXPIRED' }, { status: 'ACTIVE', endsAt: { lte: now } }];
    else if (filter.status === 'ACTIVE') Object.assign(where, { status: 'ACTIVE', endsAt: { gt: now } });
    else if (filter.status) where.status = filter.status as SubscriptionStatus;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.subscription.count({ where }),
      this.prisma.subscription.findMany({ where, orderBy: { endsAt: 'asc' }, skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map((r) => SubscriptionMapper.toDomain(r, this.idGen)), total, page);
  }
  async dueForScan(horizon: Date, limit: number): Promise<Subscription[]> {
    const rows = await this.prisma.subscription.findMany({ where: { status: 'ACTIVE', endsAt: { lte: horizon } }, orderBy: { endsAt: 'asc' }, take: limit });
    return rows.map((r) => SubscriptionMapper.toDomain(r, this.idGen));
  }

  async save(sub: Subscription, tx?: TxContext): Promise<void> {
    if (tx) await this.write(tx as Db, sub);
    else await this.prisma.$transaction((c) => this.write(c, sub));
  }

  private async write(db: Db, sub: Subscription): Promise<void> {
    const row = SubscriptionMapper.toRow(sub);
    const { id, ...rest } = row; void id;
    await db.subscription.upsert({ where: { id: row.id }, create: row, update: rest });
    const history = sub.pullHistory();
    if (history.length) await db.subscriptionEvent.createMany({ data: history.map((h) => ({ ...h, subscriptionId: row.id })) });
    const events = this.outbox.rows(sub.pullFacts());
    if (events.length) await db.outboxEvent.createMany({ data: events });
  }
}
