import { Injectable } from '@nestjs/common';
import type { DomainEvent } from '@elevage/contracts';
import { OutboxRecord, OutboxStore } from '@elevage/messaging';
import { PrismaService } from '../prisma/prisma.service';

interface Row { id: string; payload: DomainEvent; attempts: number }

/** Outbox du service auth, dans sa propre base. La réservation par lot (SKIP LOCKED) permet de lancer plusieurs instances. */
@Injectable()
export class PrismaOutboxStore extends OutboxStore {
  constructor(private readonly prisma: PrismaService) { super(); }

  async claimBatch(limit: number, lockSeconds: number): Promise<OutboxRecord[]> {
    const table = `"${this.prisma.schema.replace(/"/g, '')}"."outbox_events"`;
    const rows = await this.prisma.$queryRawUnsafe<Row[]>(
      `UPDATE ${table} SET "lockedUntil" = now() + ($2 || ' seconds')::interval, "attempts" = "attempts" + 1
       WHERE "id" IN (SELECT "id" FROM ${table} WHERE "publishedAt" IS NULL AND ("lockedUntil" IS NULL OR "lockedUntil" < now()) ORDER BY "createdAt" LIMIT $1 FOR UPDATE SKIP LOCKED)
       RETURNING "id", "payload", "attempts"`, limit, String(lockSeconds));
    return rows.map((r) => ({ id: r.id, event: r.payload, attempts: r.attempts }));
  }
  async markPublished(ids: string[]): Promise<void> {
    await this.prisma.outboxEvent.updateMany({ where: { id: { in: ids } }, data: { publishedAt: new Date(), lockedUntil: null } });
  }
  async markFailed(id: string, error: string): Promise<void> {
    await this.prisma.outboxEvent.update({ where: { id }, data: { lastError: error.slice(0, 500), lockedUntil: null } });
  }
}
