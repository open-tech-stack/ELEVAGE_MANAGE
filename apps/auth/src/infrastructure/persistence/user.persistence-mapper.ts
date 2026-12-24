import type { Prisma, User as UserRow } from '../prisma/generated/client';
import { PlatformRole, UserStatus } from '@elevage/contracts';
import { User } from '../../domain/user.entity';

/** Traduit entre la ligne de base de données et l'entité du domaine. Le domaine ne connaît pas Prisma. */
export const UserPersistenceMapper = {
  toDomain(row: UserRow): User {
    return User.restore({
      id: row.id, name: row.name, phone: row.phone, codeHash: row.codeHash, codeChangedAt: row.codeChangedAt, mustChangeCode: row.mustChangeCode,
      platformRole: row.platformRole as PlatformRole, status: row.status as UserStatus, blockedReason: row.blockedReason, blockedAt: row.blockedAt, blockedBy: row.blockedBy,
      suspicious: row.suspicious, failedAttempts: row.failedAttempts, lockedUntil: row.lockedUntil, lastLoginAt: row.lastLoginAt, createdBy: row.createdBy,
      metadata: (row.metadata ?? {}) as Record<string, unknown>, createdAt: row.createdAt, updatedAt: row.updatedAt,
    });
  },
  toRow(user: User): Prisma.UserUncheckedCreateInput {
    const p = user.snapshot;
    return {
      id: p.id, name: p.name, phone: p.phone, codeHash: p.codeHash, codeChangedAt: p.codeChangedAt, mustChangeCode: p.mustChangeCode,
      platformRole: p.platformRole, status: p.status, blockedReason: p.blockedReason, blockedAt: p.blockedAt, blockedBy: p.blockedBy,
      suspicious: p.suspicious, failedAttempts: p.failedAttempts, lockedUntil: p.lockedUntil, lastLoginAt: p.lastLoginAt, createdBy: p.createdBy,
      metadata: p.metadata as Prisma.InputJsonValue, createdAt: p.createdAt, updatedAt: p.updatedAt,
    };
  },
};
