import { Inject, Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { AccountBlockedError, AccountLockedError, InvalidCredentialsError } from '../../domain/errors';
import { LOGIN_POLICY, LoginPolicy } from '../../domain/login-policy';
import { PhoneNumber, PhoneRules } from '../../domain/phone-number';
import { LoginEventRepository } from '../../domain/ports/login-event.repository';
import { CodeHasher } from '../../domain/ports/security.ports';
import { UserRepository } from '../../domain/ports/user.repository';
import { PHONE_RULES } from '../phone-rules';
import { SessionIssuer } from '../services/session-issuer.service';
import { AuthResult, ClientInfo } from '../views';

export interface LoginCommand { phone: string; code: string }

@Injectable()
export class LoginUseCase {
  /** Empreinte factice : un numéro inconnu coûte le même temps de calcul qu'un numéro connu (pas de devinette par chronométrage). */
  private dummyHash?: Promise<string>;

  constructor(
    private readonly users: UserRepository, private readonly hasher: CodeHasher, private readonly clock: Clock, private readonly sessions: SessionIssuer,
    private readonly events: LoginEventRepository, @Inject(PHONE_RULES) private readonly rules: PhoneRules, @Inject(LOGIN_POLICY) private readonly policy: LoginPolicy,
  ) {}

  async execute(cmd: LoginCommand, client: ClientInfo): Promise<AuthResult> {
    const now = this.clock.now();
    let phone: PhoneNumber;
    try { phone = PhoneNumber.parse(cmd.phone, this.rules); } catch { await this.hasher.verify(await this.dummy(), cmd.code); throw new InvalidCredentialsError(); }
    const user = await this.users.findByPhone(phone.value);
    const log = (success: boolean, reason?: string) => this.events.record({ userId: user?.id ?? null, phone: phone.value, success, reason, ip: client.ip, at: now });

    if (!user) { await this.hasher.verify(await this.dummy(), cmd.code); await log(false, 'unknown-phone'); throw new InvalidCredentialsError(); }
    if (user.isBlocked) { await log(false, 'blocked'); throw new AccountBlockedError(user.snapshot.blockedReason); }
    if (user.isLocked(now)) { await log(false, 'locked'); throw new AccountLockedError(user.retryAfterSeconds(now)); }

    if (!(await this.hasher.verify(user.codeHash, cmd.code))) {
      const outcome = user.registerFailure(now, this.policy);
      await this.users.save(user);
      await log(false, outcome.locked ? 'locked-now' : 'wrong-code');
      if (outcome.locked) throw new AccountLockedError(user.retryAfterSeconds(now));
      throw new InvalidCredentialsError(outcome.attemptsLeft);
    }
    user.registerSuccess(now, client.ip);
    await this.users.save(user);
    await log(true);
    return this.sessions.open(user, client);
  }

  private dummy(): Promise<string> { return (this.dummyHash ??= this.hasher.hash('000000')); }
}
