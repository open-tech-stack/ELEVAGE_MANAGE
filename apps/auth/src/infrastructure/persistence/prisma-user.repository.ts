import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator, RequestContextStore } from '@elevage/common';
import type { DomainEvent, Page } from '@elevage/contracts';
import type { Prisma } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { User } from '../../domain/user.entity';
import { PageRequest, UserFilter, UserRepository } from '../../domain/ports/user.repository';
import { UserPersistenceMapper } from './user.persistence-mapper';

@Injectable()
export class PrismaUserRepository extends UserRepository {
  constructor(private readonly prisma: PrismaService, private readonly ids: IdGenerator, private readonly clock: Clock) { super(); }

  async findById(id: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? UserPersistenceMapper.toDomain(row) : null;
  }
  async findByPhone(phone: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { phone } });
    return row ? UserPersistenceMapper.toDomain(row) : null;
  }
  async existsPlatformStaff(): Promise<boolean> {
    return (await this.prisma.user.count({ where: { platformRole: { not: 'NONE' } }, take: 1 })) > 0;
  }

  async search(filter: UserFilter, page: PageRequest): Promise<Page<User>> {
    const where: Prisma.UserWhereInput = {
      ...(filter.status && { status: filter.status }),
      ...(filter.suspicious !== undefined && { suspicious: filter.suspicious }),
      ...(filter.platformRole && { platformRole: filter.platformRole }),
      ...(filter.staffOnly && { platformRole: { not: 'NONE' } }),
      ...(filter.q && { OR: [{ name: { contains: filter.q, mode: 'insensitive' } }, { phone: { contains: filter.q.replace(/[\s+]/g, '') } }] }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return { items: rows.map(UserPersistenceMapper.toDomain), meta: { page: page.page, pageSize: page.pageSize, total, totalPages: Math.max(1, Math.ceil(total / page.pageSize)) } };
  }

  async save(user: User): Promise<void> {
    const row = UserPersistenceMapper.toRow(user);
    const update: Partial<typeof row> = { ...row };
    delete update.id;
    const facts = user.pullFacts();
    const correlationId = RequestContextStore.correlationId();
    const outbox = facts.map((f) => {
      const event: DomainEvent = { id: this.ids.next(), type: f.type, version: 1, occurredAt: this.clock.now().toISOString(), farmId: null, actorId: f.actorId ?? null, correlationId, payload: f.payload };
      return { id: event.id, type: event.type, payload: event as unknown as Prisma.InputJsonValue };
    });
    await this.prisma.$transaction([
      this.prisma.user.upsert({ where: { id: row.id }, create: row, update }),
      ...(outbox.length ? [this.prisma.outboxEvent.createMany({ data: outbox })] : []),
    ]);
  }
}
