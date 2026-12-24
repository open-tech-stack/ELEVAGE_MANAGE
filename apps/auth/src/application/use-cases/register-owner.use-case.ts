import { Inject, Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { AccessCode } from '../../domain/access-code';
import { PhoneAlreadyUsedError } from '../../domain/errors';
import { LOGIN_POLICY, LoginPolicy } from '../../domain/login-policy';
import { PhoneNumber } from '../../domain/phone-number';
import { CodeHasher } from '../../domain/ports/security.ports';
import { UserRepository } from '../../domain/ports/user.repository';
import { User } from '../../domain/user.entity';
import { PHONE_RULES } from '../phone-rules';
import { SessionIssuer } from '../services/session-issuer.service';
import { AuthResult, ClientInfo } from '../views';
import type { PhoneRules } from '../../domain/phone-number';

export interface RegisterOwnerCommand { name: string; phone: string; code: string }

/** Inscription libre d'un propriétaire. La session s'ouvre aussitôt ; la ferme se crée ensuite (service farms). */
@Injectable()
export class RegisterOwnerUseCase {
  constructor(
    private readonly users: UserRepository, private readonly hasher: CodeHasher, private readonly ids: IdGenerator, private readonly clock: Clock,
    private readonly sessions: SessionIssuer, @Inject(PHONE_RULES) private readonly rules: PhoneRules, @Inject(LOGIN_POLICY) private readonly policy: LoginPolicy,
  ) {}

  async execute(cmd: RegisterOwnerCommand, client: ClientInfo): Promise<AuthResult> {
    AccessCode.assertValid(cmd.code, this.policy.codeLength);
    const phone = PhoneNumber.parse(cmd.phone, this.rules);
    if (await this.users.findByPhone(phone.value)) throw new PhoneAlreadyUsedError();
    const user = User.register({ id: this.ids.next(), name: cmd.name, phone: phone.value, codeHash: await this.hasher.hash(cmd.code), now: this.clock.now() });
    await this.users.save(user);
    return this.sessions.open(user, client);
  }
}
