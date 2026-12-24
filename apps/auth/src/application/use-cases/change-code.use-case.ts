import { Inject, Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { AccessCode } from '../../domain/access-code';
import { InvalidCredentialsError, UserNotFoundError } from '../../domain/errors';
import { LOGIN_POLICY, LoginPolicy } from '../../domain/login-policy';
import { CodeHasher } from '../../domain/ports/security.ports';
import { SessionRepository } from '../../domain/ports/session.repository';
import { UserRepository } from '../../domain/ports/user.repository';

@Injectable()
export class ChangeCodeUseCase {
  constructor(private readonly users: UserRepository, private readonly hasher: CodeHasher, private readonly sessions: SessionRepository, private readonly clock: Clock, @Inject(LOGIN_POLICY) private readonly policy: LoginPolicy) {}

  /** Exige le code actuel ; les mauvais essais comptent comme à la connexion. Les autres appareils sont déconnectés. */
  async execute(input: { userId: string; sessionId: string; currentCode: string; newCode: string }): Promise<void> {
    AccessCode.assertValid(input.newCode, this.policy.codeLength);
    const now = this.clock.now();
    const user = await this.users.findById(input.userId);
    if (!user) throw new UserNotFoundError();
    if (!(await this.hasher.verify(user.codeHash, input.currentCode))) {
      const outcome = user.registerFailure(now, this.policy);
      await this.users.save(user);
      throw new InvalidCredentialsError(outcome.locked ? 0 : outcome.attemptsLeft);
    }
    user.setCode(await this.hasher.hash(input.newCode), now, { mustChange: false, by: user.id, announce: false });
    await this.users.save(user);
    await this.sessions.revokeAllForUser(user.id, now, input.sessionId);
  }
}
