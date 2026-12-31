import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { AnnouncementAudience, AnnouncementKind, AnnouncementLevel, Page } from '@elevage/contracts';
import { Announcement } from '../../domain/announcement.entity';
import { AnnouncementRepository, PageRequest } from '../../domain/ports/ports';
import type { Announcement as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';

const toDomain = (r: Row): Announcement => Announcement.restore({ id: r.id, title: r.title, body: r.body, level: r.level as AnnouncementLevel, kind: r.kind as AnnouncementKind, audience: r.audience as AnnouncementAudience, startsAt: r.startsAt, endsAt: r.endsAt, createdBy: r.createdBy, createdAt: r.createdAt, updatedAt: r.updatedAt });

@Injectable()
export class PrismaAnnouncementRepository extends AnnouncementRepository {
  constructor(private readonly prisma: PrismaService) { super(); }

  async find(id: string): Promise<Announcement | null> { const r = await this.prisma.announcement.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async searchAll(page: PageRequest): Promise<Page<Announcement>> {
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.announcement.count(),
      this.prisma.announcement.findMany({ orderBy: [{ startsAt: 'desc' }, { id: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async active(now: Date): Promise<Announcement[]> {
    return (await this.prisma.announcement.findMany({ where: { startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, orderBy: [{ startsAt: 'desc' }, { id: 'desc' }], take: 50 })).map(toDomain);
  }
  async save(a: Announcement): Promise<void> {
    const { id, ...rest } = { ...a.snapshot };
    await this.prisma.announcement.upsert({ where: { id }, create: { id, ...rest }, update: rest });
  }
  async delete(id: string): Promise<void> {
    await this.prisma.$transaction([this.prisma.announcementRead.deleteMany({ where: { announcementId: id } }), this.prisma.announcement.deleteMany({ where: { id } })]);
  }
  async readIds(userId: string, ids: string[]): Promise<Set<string>> {
    if (!ids.length) return new Set();
    return new Set((await this.prisma.announcementRead.findMany({ where: { userId, announcementId: { in: ids } }, select: { announcementId: true } })).map((r) => r.announcementId));
  }
  async markRead(announcementId: string, userId: string, now: Date): Promise<void> {
    await this.prisma.announcementRead.createMany({ data: [{ announcementId, userId, readAt: now }], skipDuplicates: true });
  }
}
