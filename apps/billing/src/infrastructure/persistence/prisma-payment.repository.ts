import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { Page } from '@elevage/contracts';
import { ReferenceAlreadyUsedError } from '../../domain/errors';
import { Payment } from '../../domain/payment.entity';
import { PageRequest, PaymentFilter, PaymentRepository, TxContext } from '../../domain/ports/repositories';
import type { Prisma } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentMapper } from './billing.persistence-mappers';
import { OutboxWriter } from './outbox-writer';
import type { Db } from './prisma-unit-of-work';

@Injectable()
export class PrismaPaymentRepository extends PaymentRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string): Promise<Payment | null> { const r = await this.prisma.payment.findUnique({ where: { id } }); return r ? PaymentMapper.toDomain(r) : null; }
  async findOpenByOwner(ownerId: string): Promise<Payment | null> {
    const r = await this.prisma.payment.findFirst({ where: { ownerId, status: 'SUBMITTED' }, orderBy: { submittedAt: 'desc' } });
    return r ? PaymentMapper.toDomain(r) : null;
  }
  async lastRejected(ownerId: string): Promise<Payment | null> {
    const r = await this.prisma.payment.findFirst({ where: { ownerId, status: 'REJECTED' }, orderBy: { updatedAt: 'desc' } });
    return r ? PaymentMapper.toDomain(r) : null;
  }
  async referenceUsed(reference: string, exceptPaymentId?: string): Promise<boolean> {
    const ref = reference.trim();
    const n = await this.prisma.payment.count({ where: { OR: [{ receivedReference: ref }], ...(exceptPaymentId && { NOT: { id: exceptPaymentId } }) } });
    return n > 0;
  }
  async search(filter: PaymentFilter, page: PageRequest): Promise<Page<Payment>> {
    const where: Prisma.PaymentWhereInput = { ...(filter.status && { status: filter.status }), ...(filter.ownerId && { ownerId: filter.ownerId }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({ where, orderBy: { submittedAt: 'desc' }, skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(PaymentMapper.toDomain), total, page);
  }

  async save(payment: Payment, tx?: TxContext): Promise<void> {
    try {
      if (tx) await this.write(tx as Db, payment);
      else await this.prisma.$transaction((c) => this.write(c, payment));
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new ReferenceAlreadyUsedError();
      throw e;
    }
  }

  private async write(db: Db, payment: Payment): Promise<void> {
    const row = PaymentMapper.toRow(payment);
    const { id, ...rest } = row; void id;
    await db.payment.upsert({ where: { id: row.id }, create: row, update: rest });
    const events = this.outbox.rows(payment.pullFacts());
    if (events.length) await db.outboxEvent.createMany({ data: events });
  }
}
