import { Injectable } from '@nestjs/common';
import { Batch } from '../../domain/batch.entity';
import { BatchRepository } from '../../domain/ports/repositories';
import { PrismaService } from '../prisma/prisma.service';
import { BatchMapper } from './farms.persistence-mappers';
import { OutboxWriter } from './outbox-writer';

@Injectable()
export class PrismaBatchRepository extends BatchRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }
  async find(id: string): Promise<Batch | null> { const r = await this.prisma.batch.findUnique({ where: { id } }); return r ? BatchMapper.toDomain(r) : null; }
  async listByFarm(farmId: string, opts?: { status?: string }): Promise<Batch[]> {
    const rows = await this.prisma.batch.findMany({ where: { farmId, ...(opts?.status && { status: opts.status as 'ACTIVE' | 'CLOSED' }) }, orderBy: [{ startedOn: 'desc' }, { createdAt: 'desc' }] });
    return rows.map(BatchMapper.toDomain);
  }
  countActiveByOwner(ownerId: string): Promise<number> { return this.prisma.batch.count({ where: { ownerId, status: 'ACTIVE' } }); }
  countActiveByFarm(farmId: string): Promise<number> { return this.prisma.batch.count({ where: { farmId, status: 'ACTIVE' } }); }

  async save(batch: Batch): Promise<void> {
    const row = BatchMapper.toRow(batch); const { id, ...rest } = row; void id;
    const events = this.outbox.rows(batch.pullFacts());
    await this.prisma.$transaction([
      this.prisma.batch.upsert({ where: { id: row.id }, create: row, update: rest }),
      ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : []),
    ]);
  }
  async delete(batch: Batch): Promise<void> {
    const events = this.outbox.rows(batch.pullFacts());
    await this.prisma.$transaction([
      this.prisma.batch.delete({ where: { id: batch.id } }),
      ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : []),
    ]);
  }
}
