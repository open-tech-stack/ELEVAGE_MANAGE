import { Inject, Injectable } from '@nestjs/common';
import { Clock, ForbiddenError } from '@elevage/common';
import { PlatformRole } from '@elevage/contracts';
import { CannotBlockSelfError, UserNotFoundError } from '../../domain/errors';
import { LOGIN_POLICY, LoginPolicy } from '../../domain/login-policy';
import { CodeDelivery, CodeGenerator, CodeHasher } from '../../domain/ports/security.ports';
import { SessionRepository } from '../../domain/ports/session.repository';
import { UserRepository } from '../../domain/ports/user.repository';
import { User } from '../../domain/user.entity';
import { UserViewMapper } from '../mappers/user-view.mapper';
import { IssuedCodeResult, UserView } from '../views';

export interface Actor { userId: string; platformRole: PlatformRole }

/** Base commune : charge le compte visé et applique la règle « seul un super admin agit sur le personnel Open Numeric ». */
abstract class ModerationUseCase {
  constructor(protected readonly users: UserRepository, protected readonly mapper: UserViewMapper, protected readonly clock: Clock) {}
  protected async target(id: string, actor: Actor): Promise<User> {
    const user = await this.users.findById(id);
    if (!user) throw new UserNotFoundError();
    if (user.isPlatformStaff && actor.platformRole !== PlatformRole.SuperAdmin) throw new ForbiddenError('Seul un super administrateur peut agir sur un compte Open Numeric');
    return user;
  }
}

@Injectable()
export class BlockUserUseCase extends ModerationUseCase {
  constructor(users: UserRepository, mapper: UserViewMapper, clock: Clock, private readonly sessions: SessionRepository) { super(users, mapper, clock); }
  /** Blocage : le compte ne peut plus se connecter et toutes ses sessions sont coupées immédiatement. */
  async execute(input: { userId: string; reason: string; actor: Actor }): Promise<UserView> {
    if (input.userId === input.actor.userId) throw new CannotBlockSelfError();
    const user = await this.target(input.userId, input.actor);
    const now = this.clock.now();
    user.block(input.reason, input.actor.userId, now);
    await this.users.save(user);
    await this.sessions.revokeAllForUser(user.id, now);
    return this.mapper.toView(user);
  }
}

@Injectable()
export class UnblockUserUseCase extends ModerationUseCase {
  constructor(users: UserRepository, mapper: UserViewMapper, clock: Clock, private readonly hasher: CodeHasher, private readonly generator: CodeGenerator, private readonly delivery: CodeDelivery, @Inject(LOGIN_POLICY) private readonly policy: LoginPolicy) { super(users, mapper, clock); }
  /** Réactivation avec un nouveau code (l'ancien a pu être compromis). */
  async execute(input: { userId: string; actor: Actor }): Promise<IssuedCodeResult> {
    const user = await this.target(input.userId, input.actor);
    const now = this.clock.now();
    const code = this.generator.generate(this.policy.codeLength);
    user.unblock(input.actor.userId, now);
    user.setCode(await this.hasher.hash(code), now, { mustChange: true, by: input.actor.userId, announce: false });
    await this.users.save(user);
    await this.delivery.deliver({ userId: user.id, name: user.name, phone: user.phone, code, reason: 'account-reactivated' });
    return { user: this.mapper.toView(user), code };
  }
}

@Injectable()
export class FlagUserUseCase extends ModerationUseCase {
  constructor(users: UserRepository, mapper: UserViewMapper, clock: Clock) { super(users, mapper, clock); }
  async execute(input: { userId: string; suspicious: boolean; actor: Actor }): Promise<UserView> {
    const user = await this.target(input.userId, input.actor);
    user.flagSuspicious(input.suspicious, input.actor.userId, this.clock.now());
    await this.users.save(user);
    return this.mapper.toView(user);
  }
}

@Injectable()
export class ResetCodeUseCase extends ModerationUseCase {
  constructor(users: UserRepository, mapper: UserViewMapper, clock: Clock, private readonly hasher: CodeHasher, private readonly generator: CodeGenerator, private readonly delivery: CodeDelivery, private readonly sessions: SessionRepository, @Inject(LOGIN_POLICY) private readonly policy: LoginPolicy) { super(users, mapper, clock); }
  /** Code oublié ou compte piraté : nouveau code, anciennes sessions coupées. */
  async execute(input: { userId: string; actor: Actor }): Promise<IssuedCodeResult> {
    const user = await this.target(input.userId, input.actor);
    const now = this.clock.now();
    const code = this.generator.generate(this.policy.codeLength);
    user.setCode(await this.hasher.hash(code), now, { mustChange: true, by: input.actor.userId, announce: true });
    await this.users.save(user);
    await this.sessions.revokeAllForUser(user.id, now);
    await this.delivery.deliver({ userId: user.id, name: user.name, phone: user.phone, code, reason: 'code-reset' });
    return { user: this.mapper.toView(user), code };
  }
}
