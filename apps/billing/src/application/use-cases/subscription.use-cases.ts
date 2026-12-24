import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { Entitlements, OwnerAccessState, Page } from '@elevage/contracts';
import { SubscriptionNotFoundError } from '../../domain/errors';
import { PageRequest, PaymentRepository, PlanRepository, SubscriptionFilter, SubscriptionRepository, UnitOfWork } from '../../domain/ports/repositories';
import { Subscription } from '../../domain/subscription.entity';
import { BillingMapper } from '../mappers';
import { BillingSupport } from '../services/billing-support.service';
import { MySubscriptionView, SubscriptionView } from '../views';

/** Où en est le propriétaire, et quelle est la prochaine étape à lui montrer. */
@Injectable()
export class GetMySubscriptionUseCase {
  constructor(private readonly subs: SubscriptionRepository, private readonly payments: PaymentRepository, private readonly plans: PlanRepository, private readonly mapper: BillingMapper, private readonly clock: Clock) {}

  async execute(ownerId: string): Promise<MySubscriptionView> {
    const now = this.clock.now();
    const [sub, pending, rejected] = await Promise.all([this.subs.findByOwner(ownerId), this.payments.findOpenByOwner(ownerId), this.payments.lastRejected(ownerId)]);
    const view = sub ? this.mapper.subscription(sub, await this.plans.find(sub.planId), await this.subs.history(sub.id, 20)) : null;
    const status = sub?.effectiveStatus(now);
    const state: OwnerAccessState = status ?? (pending ? 'PENDING' : 'NONE');
    const next: MySubscriptionView['next'] =
      status === 'ACTIVE' ? 'create-farm' : status === 'SUSPENDED' ? 'contact-support' : pending ? 'wait-verification' : sub ? 'renew' : 'choose-plan';
    return {
      state, locked: status !== 'ACTIVE', subscription: view, pendingPayment: pending ? this.mapper.payment(pending) : null,
      lastRejectedPayment: rejected && !pending && (!sub || rejected.snapshot.updatedAt > sub.snapshot.updatedAt) ? this.mapper.payment(rejected) : null, next,
    };
  }
}

/** Réponse aux autres services (farms, tasks, ai-gateway) : ce que le propriétaire a le droit de faire. */
@Injectable()
export class GetEntitlementsUseCase {
  constructor(private readonly subs: SubscriptionRepository, private readonly payments: PaymentRepository, private readonly plans: PlanRepository, private readonly clock: Clock) {}
  async execute(ownerId: string): Promise<Entitlements> {
    const now = this.clock.now();
    const sub = await this.subs.findByOwner(ownerId);
    if (!sub) return { ownerId, state: (await this.payments.findOpenByOwner(ownerId)) ? 'PENDING' : 'NONE', locked: true, plan: null, endsAt: null };
    const plan = await this.plans.find(sub.planId);
    return {
      ownerId, state: sub.effectiveStatus(now), locked: sub.isLocked(now), endsAt: sub.snapshot.endsAt.toISOString(),
      plan: plan ? { id: plan.id, name: plan.props.name, limits: plan.props.limits, features: plan.props.features } : null,
    };
  }
}

@Injectable()
export class ListSubscriptionsUseCase {
  constructor(private readonly subs: SubscriptionRepository, private readonly plans: PlanRepository, private readonly mapper: BillingMapper) {}
  async execute(filter: SubscriptionFilter, page: PageRequest): Promise<Page<SubscriptionView>> {
    const r = await this.subs.search(filter, page);
    const plans = new Map((await this.plans.list()).map((p) => [p.id, p]));
    return { items: r.items.map((s) => this.mapper.subscription(s, plans.get(s.planId) ?? null)), meta: r.meta };
  }
}

@Injectable()
export class GetSubscriptionUseCase {
  constructor(private readonly subs: SubscriptionRepository, private readonly plans: PlanRepository, private readonly mapper: BillingMapper) {}
  async execute(ownerId: string): Promise<SubscriptionView> {
    const s = await this.subs.findByOwner(ownerId);
    if (!s) throw new SubscriptionNotFoundError();
    return this.mapper.subscription(s, await this.plans.find(s.planId), await this.subs.history(s.id, 100));
  }
}

export type ManageAction =
  | { type: 'extend'; days: number; note?: string | null }
  | { type: 'change-plan'; planId: string; note?: string | null }
  | { type: 'suspend'; reason: string }
  | { type: 'resume' }
  | { type: 'terminate'; reason: string };

/** Actions d'Open Numeric sur l'abonnement d'un propriétaire : prolonger, changer de formule, suspendre, reprendre, résilier. */
@Injectable()
export class ManageSubscriptionUseCase {
  constructor(private readonly subs: SubscriptionRepository, private readonly uow: UnitOfWork, private readonly support: BillingSupport, private readonly mapper: BillingMapper, private readonly plans: PlanRepository) {}

  async execute(input: { ownerId: string; actorId: string; action: ManageAction }): Promise<SubscriptionView> {
    const sub = await this.subs.findByOwner(input.ownerId);
    if (!sub) throw new SubscriptionNotFoundError();
    const now = this.support.now();
    const a = input.action;
    switch (a.type) {
      case 'extend': sub.extend(a.days, a.note ?? null, input.actorId, now); break;
      case 'change-plan': await this.support.plan(a.planId); sub.changePlan(a.planId, a.note ?? null, input.actorId, now); break;
      case 'suspend': sub.suspend(a.reason, input.actorId, now); break;
      case 'resume': sub.resume(input.actorId, now); break;
      case 'terminate': sub.terminate(a.reason, input.actorId, now); break;
    }
    await this.uow.run((tx) => this.subs.save(sub, tx));
    return this.mapper.subscription(sub, await this.plans.find(sub.planId), await this.subs.history(sub.id, 20));
  }
}

/** Contrôle périodique des échéances : expire les abonnements échus et envoie le rappel avant l'échéance (une seule fois chacun). */
@Injectable()
export class ScanExpirationsUseCase {
  constructor(private readonly subs: SubscriptionRepository, private readonly uow: UnitOfWork, private readonly support: BillingSupport) {}
  async execute(): Promise<number> {
    const now = this.support.now();
    const horizon = new Date(now.getTime() + this.support.config.EXPIRING_NOTICE_DAYS * 86_400_000);
    let touched = 0;
    for (const sub of await this.subs.dueForScan(horizon, 200)) {
      const before = sub.snapshot.updatedAt;
      sub.scan(now, this.support.config.EXPIRING_NOTICE_DAYS);
      if (sub.snapshot.updatedAt !== before) { await this.uow.run((tx) => this.subs.save(sub, tx)); touched++; }
    }
    return touched;
  }
}

export type { Subscription };
