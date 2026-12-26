import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { NotificationKind, Page, SmsStatus } from '@elevage/contracts';
import { PageRequest, SmsFilter, SmsRepository } from '../../domain/ports/ports';
import { SmsMessage } from '../../domain/sms.entity';
import type { SmsMessage as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';

const toDomain = (r: Row): SmsMessage => SmsMessage.restore({
  id: r.id, userId: r.userId, phone: r.phone, text: r.text, kind: r.kind as NotificationKind, status: r.status as SmsStatus, provider: r.provider, error: r.error, dedupeKey: r.dedupeKey, createdAt: r.createdAt, sentAt: r.sentAt,
});

@Injectable()
export class PrismaSmsRepository extends SmsRepository {
  constructor(private readonly prisma: PrismaService) { super(); }

  async insertIfNew(s: SmsMessage): Promise<boolean> { return (await this.prisma.smsMessage.createMany({ data: [{ ...s.snapshot }], skipDuplicates: true })).count === 1; }
  async save(s: SmsMessage): Promise<void> { const { id, ...rest } = { ...s.snapshot }; await this.prisma.smsMessage.update({ where: { id }, data: rest }); }
  async search(f: SmsFilter, page: PageRequest): Promise<Page<SmsMessage>> {
    const where = { ...(f.status && { status: f.status }), ...(f.userId && { userId: f.userId }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.smsMessage.count({ where }),
      this.prisma.smsMessage.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
}
