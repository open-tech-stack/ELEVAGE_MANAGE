import { Injectable } from '@nestjs/common';
import type { MemberRole } from '@elevage/contracts';
import { MemberAlreadyInFarmError } from '../../domain/errors';
import { Member } from '../../domain/member.entity';
import { MemberRepository } from '../../domain/ports/repositories';
import { PrismaService } from '../prisma/prisma.service';
import { MemberMapper } from './farms.persistence-mappers';
import { OutboxWriter } from './outbox-writer';

@Injectable()
export class PrismaMemberRepository extends MemberRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }
  async find(id: string): Promise<Member | null> { const r = await this.prisma.member.findUnique({ where: { id } }); return r ? MemberMapper.toDomain(r) : null; }
  async findInFarm(farmId: string, userId: string): Promise<Member | null> { const r = await this.prisma.member.findUnique({ where: { farmId_userId: { farmId, userId } } }); return r ? MemberMapper.toDomain(r) : null; }
  async listByFarm(farmId: string): Promise<Member[]> { return (await this.prisma.member.findMany({ where: { farmId }, orderBy: { createdAt: 'asc' } })).map(MemberMapper.toDomain); }
  async listByUser(userId: string): Promise<Member[]> { return (await this.prisma.member.findMany({ where: { userId } })).map(MemberMapper.toDomain); }
  countByOwnerAndRole(ownerId: string, role: MemberRole): Promise<number> { return this.prisma.member.count({ where: { ownerId, role } }); }

  async save(member: Member): Promise<void> {
    const row = MemberMapper.toRow(member); const { id, ...rest } = row; void id;
    const events = this.outbox.rows(member.pullFacts());
    try {
      await this.prisma.$transaction([
        this.prisma.member.upsert({ where: { id: row.id }, create: row, update: rest }),
        ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : []),
      ]);
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new MemberAlreadyInFarmError();
      throw e;
    }
  }
  async delete(member: Member): Promise<void> {
    const events = this.outbox.rows(member.pullFacts());
    await this.prisma.$transaction([
      this.prisma.member.delete({ where: { id: member.id } }),
      ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : []),
    ]);
  }
}
