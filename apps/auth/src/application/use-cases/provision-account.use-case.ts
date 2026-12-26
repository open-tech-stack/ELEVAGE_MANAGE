import { Inject, Injectable } from '@nestjs/common';
import { Clock, IdGenerator, PhoneNumber, PhoneRules } from '@elevage/common';
import { LOGIN_POLICY, LoginPolicy } from '../../domain/login-policy';
import { CodeDelivery, CodeGenerator, CodeHasher } from '../../domain/ports/security.ports';
import { UserRepository } from '../../domain/ports/user.repository';
import { User } from '../../domain/user.entity';
import { PHONE_RULES } from '../phone-rules';

export interface ProvisionedAccount { userId: string; name: string; phone: string; created: boolean; code: string | null }

/**
 * Demandé par le service farms quand un propriétaire ajoute un membre d'équipe.
 * Numéro inconnu : le compte est créé avec un code (renvoyé une seule fois). Numéro déjà connu : on réutilise le compte, sans code.
 */
@Injectable()
export class ProvisionAccountUseCase {
  constructor(
    private readonly users: UserRepository, private readonly hasher: CodeHasher, private readonly generator: CodeGenerator, private readonly delivery: CodeDelivery,
    private readonly ids: IdGenerator, private readonly clock: Clock, @Inject(PHONE_RULES) private readonly rules: PhoneRules, @Inject(LOGIN_POLICY) private readonly policy: LoginPolicy,
  ) {}

  async execute(input: { name: string; phone: string; createdBy: string }): Promise<ProvisionedAccount> {
    const phone = PhoneNumber.parse(input.phone, this.rules).value;
    const existing = await this.users.findByPhone(phone);
    if (existing) return { userId: existing.id, name: existing.snapshot.name, phone, created: false, code: null };
    const code = this.generator.generate(this.policy.codeLength);
    const user = User.register({ id: this.ids.next(), name: input.name, phone, codeHash: await this.hasher.hash(code), now: this.clock.now(), createdBy: input.createdBy, mustChangeCode: true });
    await this.users.save(user);
    await this.delivery.deliver({ userId: user.id, name: user.snapshot.name, phone, code, reason: 'account-created' });
    return { userId: user.id, name: user.snapshot.name, phone, created: true, code };
  }
}

export interface AccountContact { userId: string; name: string; phone: string; active: boolean }

/** Coordonnées d'un compte pour les autres services (notifications). Jamais de code ni de secret. */
@Injectable()
export class GetAccountContactUseCase {
  constructor(private readonly users: UserRepository) {}
  async execute(userId: string): Promise<AccountContact | null> {
    const u = await this.users.findById(userId);
    return u ? { userId: u.id, name: u.snapshot.name, phone: u.snapshot.phone, active: u.snapshot.status === 'ACTIVE' } : null;
  }
}
