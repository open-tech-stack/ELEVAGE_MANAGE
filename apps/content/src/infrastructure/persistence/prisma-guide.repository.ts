import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { GuideTopic, Page, Species, VerificationMethod, VerificationStatus } from '@elevage/contracts';
import { Attachment, Guide } from '../../domain/guide.entity';
import { GuideFilter, GuideRepository, PageRequest } from '../../domain/ports/ports';
import type { Guide as Row } from '../prisma/generated/client';
import type { Prisma } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

const toDomain = (r: Row): Guide => Guide.restore({
  id: r.id, title: r.title, summary: r.summary, body: r.body, topic: r.topic as GuideTopic, species: r.species as Species | null, ageFromDays: r.ageFromDays, ageToDays: r.ageToDays,
  published: r.published, publishedAt: r.publishedAt, verificationStatus: r.verificationStatus as VerificationStatus, verificationMethod: r.verificationMethod as VerificationMethod | null,
  verifierName: r.verifierName, verifierContact: r.verifierContact, standardReference: r.standardReference, verificationNote: r.verificationNote, verifiedAt: r.verifiedAt, verifiedBy: r.verifiedBy,
  attachments: r.attachments as unknown as Attachment[], version: r.version, createdBy: r.createdBy, updatedBy: r.updatedBy, createdAt: r.createdAt, updatedAt: r.updatedAt,
});

@Injectable()
export class PrismaGuideRepository extends GuideRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string): Promise<Guide | null> { const r = await this.prisma.guide.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async search(f: GuideFilter, page: PageRequest): Promise<Page<Guide>> {
    const q = f.q?.trim();
    const where: Prisma.GuideWhereInput = {
      ...(f.published !== undefined && { published: f.published }), ...(f.species && { OR: [{ species: f.species }, { species: null }] }), ...(f.topic && { topic: f.topic }),
      ...(f.verification && { verificationStatus: f.verification }),
      ...(q && { AND: [{ OR: [{ title: { contains: q, mode: 'insensitive' } }, { summary: { contains: q, mode: 'insensitive' } }] }] }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.guide.count({ where }),
      this.prisma.guide.findMany({ where, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async publishedFor(species: Species[]): Promise<Guide[]> {
    return (await this.prisma.guide.findMany({ where: { published: true, OR: [{ species: null }, { species: { in: species } }] }, orderBy: { title: 'asc' } })).map(toDomain);
  }
  async save(g: Guide): Promise<void> {
    const { id, attachments, ...rest } = { ...g.snapshot };
    const data = { ...rest, attachments: attachments as unknown as Prisma.InputJsonValue };
    const events = this.outbox.rows(g.pullFacts());
    await this.prisma.$transaction([this.prisma.guide.upsert({ where: { id }, create: { id, ...data }, update: data }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async delete(g: Guide): Promise<void> {
    const events = this.outbox.rows(g.pullFacts());
    await this.prisma.$transaction([this.prisma.guide.delete({ where: { id: g.id } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
}
