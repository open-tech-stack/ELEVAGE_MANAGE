import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { SessionRepository } from '../../domain/ports/session.repository';

@Injectable()
export class LogoutUseCase {
  constructor(private readonly sessions: SessionRepository, private readonly clock: Clock) {}
  /** `everywhere` : toutes les sessions de l'utilisateur (appareil perdu). */
  async execute(input: { userId: string; sessionId: string; everywhere?: boolean }): Promise<void> {
    const now = this.clock.now();
    if (input.everywhere) await this.sessions.revokeAllForUser(input.userId, now);
    else await this.sessions.revoke(input.sessionId, now);
  }
}
