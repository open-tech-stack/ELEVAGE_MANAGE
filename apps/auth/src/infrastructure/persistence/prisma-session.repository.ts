import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Session } from '../../domain/session.entity';
import { SessionRepository } from '../../domain/ports/session.repository';

@Injectable()
export class PrismaSessionRepository extends SessionRepository {
  constructor(private readonly prisma: PrismaService) { super(); }

  async create(s: Session): Promise<void> { await this.prisma.session.create({ data: s.props }); }

  async findByTokenHash(hash: string): Promise<Session | null> {
    const row = await this.prisma.session.findUnique({ where: { tokenHash: hash } });
    return row ? new Session(row) : null;
  }

  async rotate(oldId: string, next: Session, now: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.session.update({ where: { id: oldId }, data: { revokedAt: now, replacedById: next.id } }),
      this.prisma.session.create({ data: next.props }),
    ]);
  }
  async revoke(id: string, now: Date): Promise<void> { await this.prisma.session.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: now } }); }
  async revokeFamily(familyId: string, now: Date): Promise<void> { await this.prisma.session.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: now } }); }
  async revokeAllForUser(userId: string, now: Date, exceptSessionId?: string): Promise<number> {
    const r = await this.prisma.session.updateMany({ where: { userId, revokedAt: null, ...(exceptSessionId && { id: { not: exceptSessionId } }) }, data: { revokedAt: now } });
    return r.count;
  }
  async isActive(id: string, now: Date): Promise<boolean> {
    return (await this.prisma.session.count({ where: { id, revokedAt: null, expiresAt: { gt: now } } })) > 0;
  }
}
