import { Inject, Injectable } from '@nestjs/common';
import { Clock, ForbiddenError, IdGenerator, PhoneNumber, PhoneRules } from '@elevage/common';
import { LOGIN_POLICY, LoginPolicy } from '../../domain/login-policy';
import { CodeDelivery, CodeGenerator, CodeHasher } from '../../domain/ports/security.ports';
import { UserNotFoundError } from '../../domain/errors';
import { SessionRepository } from '../../domain/ports/session.repository';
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

/**
 * Un propriétaire redonne un code à un membre qu'il a lui-même fait créer (code oublié, téléphone perdu).
 * Un compte inscrit seul, ou créé par quelqu'un d'autre, ne peut pas être réinitialisé par ce biais. Le code n'est renvoyé qu'une fois et les anciennes sessions sont coupées.
 */
@Injectable()
export class ResetMemberCodeUseCase {
  constructor(
    private readonly users: UserRepository, private readonly hasher: CodeHasher, private readonly generator: CodeGenerator, private readonly delivery: CodeDelivery,
    private readonly sessions: SessionRepository, private readonly clock: Clock, @Inject(LOGIN_POLICY) private readonly policy: LoginPolicy,
  ) {}
  async execute(input: { userId: string; ownerId: string }): Promise<{ code: string }> {
    const user = await this.users.findById(input.userId);
    if (!user) throw new UserNotFoundError();
    if (user.isPlatformStaff || user.snapshot.createdBy !== input.ownerId) throw new ForbiddenError('Ce compte n\u2019a pas été créé par vous : il ne peut pas être réinitialisé ici');
    const now = this.clock.now();
    const code = this.generator.generate(this.policy.codeLength);
    user.setCode(await this.hasher.hash(code), now, { mustChange: true, by: input.ownerId, announce: true });
    await this.users.save(user);
    await this.sessions.revokeAllForUser(user.id, now);
    await this.delivery.deliver({ userId: user.id, name: user.snapshot.name, phone: user.snapshot.phone, code, reason: 'code-reset' });
    return { code };
  }
}
