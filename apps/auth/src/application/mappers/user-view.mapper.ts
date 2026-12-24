import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { User } from '../../domain/user.entity';
import { UserView } from '../views';

@Injectable()
export class UserViewMapper {
  constructor(private readonly clock: Clock) {}
  toView(user: User): UserView {
    const p = user.snapshot;
    return {
      id: p.id, name: p.name, phone: p.phone, platformRole: p.platformRole, status: p.status,
      blockedReason: p.blockedReason, blockedAt: p.blockedAt?.toISOString() ?? null, suspicious: p.suspicious,
      locked: user.isLocked(this.clock.now()), mustChangeCode: p.mustChangeCode,
      lastLoginAt: p.lastLoginAt?.toISOString() ?? null, createdBy: p.createdBy, createdAt: p.createdAt.toISOString(),
    };
  }
}
