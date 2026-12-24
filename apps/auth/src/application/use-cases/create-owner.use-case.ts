import { Inject, Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { PhoneAlreadyUsedError } from '../../domain/errors';
import { LOGIN_POLICY, LoginPolicy } from '../../domain/login-policy';
import { PhoneNumber, PhoneRules } from '../../domain/phone-number';
import { CodeDelivery, CodeGenerator, CodeHasher } from '../../domain/ports/security.ports';
import { UserRepository } from '../../domain/ports/user.repository';
import { User } from '../../domain/user.entity';
import { UserViewMapper } from '../mappers/user-view.mapper';
import { PHONE_RULES } from '../phone-rules';
import { IssuedCodeResult } from '../views';

/** Open Numeric crée un compte propriétaire : le code est généré, remis par SMS et montré une seule fois à l'opérateur. */
@Injectable()
export class CreateOwnerUseCase {
  constructor(
    private readonly users: UserRepository, private readonly hasher: CodeHasher, private readonly generator: CodeGenerator, private readonly delivery: CodeDelivery,
    private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: UserViewMapper,
    @Inject(PHONE_RULES) private readonly rules: PhoneRules, @Inject(LOGIN_POLICY) private readonly policy: LoginPolicy,
  ) {}

  async execute(input: { name: string; phone: string; actorId: string }): Promise<IssuedCodeResult> {
    const phone = PhoneNumber.parse(input.phone, this.rules);
    if (await this.users.findByPhone(phone.value)) throw new PhoneAlreadyUsedError();
    const code = this.generator.generate(this.policy.codeLength);
    const user = User.register({ id: this.ids.next(), name: input.name, phone: phone.value, codeHash: await this.hasher.hash(code), now: this.clock.now(), createdBy: input.actorId, mustChangeCode: true });
    await this.users.save(user);
    await this.delivery.deliver({ userId: user.id, name: user.name, phone: user.phone, code, reason: 'account-created' });
    return { user: this.mapper.toView(user), code };
  }
}
