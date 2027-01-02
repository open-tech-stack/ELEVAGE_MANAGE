import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { NotificationKind, Page } from '@elevage/contracts';
import { Notification } from '../../domain/notification.entity';
import { NotificationRepository, PageRequest } from '../../domain/ports/ports';
import type { Notification as Row, Prisma } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';

const toDomain = (r: Row): Notification => Notification.restore({
  id: r.id, userId: r.userId, kind: r.kind as NotificationKind, title: r.title, body: r.body, data: r.data as Record<string, unknown>, dedupeKey: r.dedupeKey, readAt: r.readAt, createdAt: r.createdAt,
});

@Injectable()
export class PrismaNotificationRepository extends NotificationRepository {
  constructor(private readonly prisma: PrismaService) { super(); }

  async find(id: string): Promise<Notification | null> { const r = await this.prisma.notification.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async search(userId: string, unreadOnly: boolean, page: PageRequest): Promise<Page<Notification>> {
    const where = { userId, ...(unreadOnly && { readAt: null }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async insertIfNew(n: Notification): Promise<boolean> {
    const { data, ...rest } = n.snapshot;
    return (await this.prisma.notification.createMany({ data: [{ ...rest, data: data as Prisma.InputJsonValue }], skipDuplicates: true })).count === 1;
  }
  async mergeAssigned(userId: string, eventId: string, title: string, since: Date): Promise<boolean> {
    const row = await this.prisma.notification.findFirst({ where: { userId, kind: 'TASK_ASSIGNED', readAt: null, createdAt: { gte: since } }, orderBy: { createdAt: 'desc' } });
    if (!row) return false;
    const d = (row.data ?? {}) as { count?: number; eventIds?: string[]; first?: string; taskId?: unknown; farmId?: unknown };
    const ids = d.eventIds ?? [];
    if (ids.includes(eventId)) return true;
    const count = (d.count ?? 1) + 1;
    const first = d.first ?? title;
    await this.prisma.notification.update({ where: { id: row.id }, data: {
      title: `${count} nouvelles tâches`, body: `${first} et ${count - 1} autre${count - 1 > 1 ? 's' : ''}. Ouvrez « Aujourd\u2019hui » pour tout voir.`,
      data: { ...d, count, first, eventIds: [...ids, eventId].slice(-200) } as Prisma.InputJsonValue } });
    return true;
  }
  async save(n: Notification): Promise<void> { await this.prisma.notification.update({ where: { id: n.id }, data: { readAt: n.snapshot.readAt } }); }
  async delete(id: string): Promise<void> { await this.prisma.notification.deleteMany({ where: { id } }); }
  async markAllRead(userId: string, now: Date): Promise<number> { return (await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: now } })).count; }
  countUnread(userId: string): Promise<number> { return this.prisma.notification.count({ where: { userId, readAt: null } }); }
}
