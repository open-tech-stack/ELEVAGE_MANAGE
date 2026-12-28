import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { MediaKind, MediaPurpose, Page } from '@elevage/contracts';
import { MediaFile } from '../../domain/media-file.entity';
import { MediaFilter, MediaRepository, PageRequest } from '../../domain/ports/ports';
import type { MediaFile as Row, Prisma } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

const toDomain = (r: Row): MediaFile => MediaFile.restore({ ...r, kind: r.kind as MediaKind, purpose: r.purpose as MediaPurpose });

@Injectable()
export class PrismaMediaRepository extends MediaRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string) { const r = await this.prisma.mediaFile.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  private where(f: MediaFilter): Prisma.MediaFileWhereInput {
    return { ...(f.farmId ? { farmId: f.farmId } : { farmId: null }), ...(f.refType && { refType: f.refType }), ...(f.refId && { refId: f.refId }), ...(f.purpose && { purpose: f.purpose }), ...(f.kind && { kind: f.kind }), ...(f.uploadedBy && { uploadedBy: f.uploadedBy }) };
  }
  async search(filter: MediaFilter, page: PageRequest): Promise<Page<MediaFile>> {
    const where = this.where(filter);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.mediaFile.count({ where }),
      this.prisma.mediaFile.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async save(file: MediaFile): Promise<void> {
    const s = { ...file.snapshot };
    const events = this.outbox.rows(file.pullFacts());
    await this.prisma.$transaction([this.prisma.mediaFile.create({ data: s }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async delete(file: MediaFile): Promise<void> {
    const events = this.outbox.rows(file.pullFacts());
    await this.prisma.$transaction([this.prisma.mediaFile.delete({ where: { id: file.id } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async deleteByFarm(farmId: string): Promise<string[]> {
    const rows = await this.prisma.mediaFile.findMany({ where: { farmId }, select: { storageKey: true } });
    await this.prisma.mediaFile.deleteMany({ where: { farmId } });
    return rows.map((r) => r.storageKey);
  }
  async usedBytes(farmId: string): Promise<number> { return (await this.prisma.mediaFile.aggregate({ where: { farmId }, _sum: { size: true } }))._sum.size ?? 0; }
}
