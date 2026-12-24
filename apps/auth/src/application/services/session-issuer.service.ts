import { Inject, Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { LOGIN_POLICY, LoginPolicy } from '../../domain/login-policy';
import { Session } from '../../domain/session.entity';
import { User } from '../../domain/user.entity';
import { AccessTokenIssuer, RefreshTokenService } from '../../domain/ports/security.ports';
import { SessionRepository } from '../../domain/ports/session.repository';
import { UserViewMapper } from '../mappers/user-view.mapper';
import { AuthResult, ClientInfo } from '../views';

/** Ouvre une session : un jeton d'accès court et un jeton de rafraîchissement à usage unique. */
@Injectable()
export class SessionIssuer {
  constructor(
    private readonly sessions: SessionRepository, private readonly access: AccessTokenIssuer, private readonly refresh: RefreshTokenService,
    private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: UserViewMapper, @Inject(LOGIN_POLICY) private readonly policy: LoginPolicy,
  ) {}

  async open(user: User, client: ClientInfo, family?: { familyId: string; replaces: Session }): Promise<AuthResult> {
    const now = this.clock.now();
    const refresh = this.refresh.generate();
    const session = new Session({
      id: this.ids.next(), userId: user.id, tokenHash: refresh.hash, familyId: family?.familyId ?? this.ids.next(),
      userAgent: client.userAgent?.slice(0, 255) ?? null, ip: client.ip, createdAt: now,
      expiresAt: new Date(now.getTime() + this.policy.refreshTtlDays * 86_400_000), revokedAt: null, replacedById: null,
    });
    if (family) await this.sessions.rotate(family.replaces.id, session, now);
    else await this.sessions.create(session);
    const access = await this.access.issue({ userId: user.id, sessionId: session.id, platformRole: user.platformRole });
    return { tokenType: 'Bearer', accessToken: access.token, expiresIn: access.expiresInSeconds, refreshToken: refresh.token, user: this.mapper.toView(user) };
  }
}
