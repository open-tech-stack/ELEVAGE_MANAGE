import { Injectable } from '@nestjs/common';
import { Farm } from '../../domain/farm.entity';
import { FarmRepository } from '../../domain/ports/repositories';
import { PrismaService } from '../prisma/prisma.service';
import { FarmMapper } from './farms.persistence-mappers';
import { OutboxWriter } from './outbox-writer';

@Injectable()
export class PrismaFarmRepository extends FarmRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }
  async find(id: string): Promise<Farm | null> { const r = await this.prisma.farm.findUnique({ where: { id } }); return r ? FarmMapper.toDomain(r) : null; }
  async listOwned(ownerId: string): Promise<Farm[]> { return (await this.prisma.farm.findMany({ where: { ownerId }, orderBy: { createdAt: 'asc' } })).map(FarmMapper.toDomain); }
  async listByIds(ids: string[]): Promise<Farm[]> { return ids.length ? (await this.prisma.farm.findMany({ where: { id: { in: ids } }, orderBy: { createdAt: 'asc' } })).map(FarmMapper.toDomain) : []; }
  countOwned(ownerId: string): Promise<number> { return this.prisma.farm.count({ where: { ownerId } }); }

  async save(farm: Farm): Promise<void> {
    const row = FarmMapper.toRow(farm); const { id, ...rest } = row; void id;
    const events = this.outbox.rows(farm.pullFacts());
    await this.prisma.$transaction([
      this.prisma.farm.upsert({ where: { id: row.id }, create: row, update: rest }),
      ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : []),
    ]);
  }
  async delete(farm: Farm): Promise<void> {
    const events = this.outbox.rows(farm.pullFacts());
    await this.prisma.$transaction([
      this.prisma.farm.delete({ where: { id: farm.id } }),
      ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : []),
    ]);
  }
}
