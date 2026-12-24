import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { AccountBlockedError, InvalidRefreshTokenError } from '../../domain/errors';
import { RefreshTokenService } from '../../domain/ports/security.ports';
import { SessionRepository } from '../../domain/ports/session.repository';
import { UserRepository } from '../../domain/ports/user.repository';
import { SessionIssuer } from '../services/session-issuer.service';
import { AuthResult, ClientInfo } from '../views';

@Injectable()
export class RefreshSessionUseCase {
  constructor(private readonly sessions: SessionRepository, private readonly users: UserRepository, private readonly refresh: RefreshTokenService, private readonly clock: Clock, private readonly issuer: SessionIssuer) {}

  async execute(refreshToken: string, client: ClientInfo): Promise<AuthResult> {
    const now = this.clock.now();
    const session = await this.sessions.findByTokenHash(this.refresh.hash(refreshToken));
    if (!session) throw new InvalidRefreshTokenError();
    // Jeton déjà utilisé ou révoqué : il a peut-être été volé. Toute la famille est coupée.
    if (session.isRevoked()) { await this.sessions.revokeFamily(session.familyId, now); throw new InvalidRefreshTokenError(); }
    if (session.isExpired(now)) throw new InvalidRefreshTokenError();
    const user = await this.users.findById(session.userId);
    if (!user) throw new InvalidRefreshTokenError();
    if (user.isBlocked) { await this.sessions.revokeAllForUser(user.id, now); throw new AccountBlockedError(user.snapshot.blockedReason); }
    return this.issuer.open(user, client, { familyId: session.familyId, replaces: session });
  }
}
