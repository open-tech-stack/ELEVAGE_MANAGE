import { Injectable } from '@nestjs/common';
import { ValidationError } from '@elevage/common';
import { Page } from '@elevage/contracts';
import { InvalidSubscriptionStateError, PaymentAlreadyPendingError, PaymentNotFoundError, ReferenceAlreadyUsedError } from '../../domain/errors';
import { Payment, PaymentStatus } from '../../domain/payment.entity';
import { PaymentRepository, SubscriptionRepository, PlanRepository, PageRequest, UnitOfWork } from '../../domain/ports/repositories';
import { Subscription } from '../../domain/subscription.entity';
import { BillingMapper } from '../mappers';
import { BillingSupport } from '../services/billing-support.service';
import { SubscriptionApplier } from '../services/subscription-applier.service';
import { PaymentView, SubscriptionView } from '../views';

export interface DeclarationCommand { ownerId: string; planId: string; months: number; method: string; payerNumber: string; amount: number; reference?: string | null; paidAt?: Date | null }

/** Le propriétaire déclare son paiement. Le montant doit être exactement celui de la formule ; la demande reste en attente jusqu'à la vérification d'Open Numeric. */
@Injectable()
export class SubmitDeclarationUseCase {
  constructor(private readonly payments: PaymentRepository, private readonly subs: SubscriptionRepository, private readonly support: BillingSupport, private readonly mapper: BillingMapper) {}

  async execute(cmd: DeclarationCommand): Promise<PaymentView> {
    const now = this.support.now();
    const quote = await this.support.quote(cmd.planId, cmd.months, cmd.method, { selfService: true });
    if (quote.amount === 0) throw new ValidationError('Formule gratuite : activez-la directement, sans paiement');
    if (await this.payments.findOpenByOwner(cmd.ownerId)) throw new PaymentAlreadyPendingError();
    if (cmd.reference && (await this.payments.referenceUsed(cmd.reference))) throw new ReferenceAlreadyUsedError();
    const sub = await this.subs.findByOwner(cmd.ownerId);
    if (sub?.snapshot.status === 'SUSPENDED') throw new InvalidSubscriptionStateError('Abonnement suspendu : contactez Open Numeric');
    const payment = Payment.declare({
      id: this.support.newId(), ownerId: cmd.ownerId, planId: cmd.planId, months: cmd.months, intent: this.support.intentFor(sub, cmd.planId, now), method: cmd.method,
      expectedAmount: quote.amount, declaredAmount: cmd.amount, payerNumber: this.support.phone(cmd.payerNumber), reference: cmd.reference ?? null, paidAt: cmd.paidAt ?? null, now,
    });
    await this.payments.save(payment);
    return this.mapper.payment(payment);
  }
}

@Injectable()
export class CancelDeclarationUseCase {
  constructor(private readonly payments: PaymentRepository, private readonly support: BillingSupport) {}
  async execute(input: { paymentId: string; ownerId: string }): Promise<void> {
    const p = await this.payments.find(input.paymentId);
    if (!p || p.ownerId !== input.ownerId) throw new PaymentNotFoundError();
    p.cancel(input.ownerId, this.support.now());
    await this.payments.save(p);
  }
}

export interface VerifyCommand { paymentId: string; receivedAmount: number; receivedReference: string; receivedAt?: Date | null; receivedFrom?: string | null; note?: string | null; actorId: string }

/**
 * Open Numeric a retrouvé le paiement dans son relevé Orange Money et saisit ce qu'il y voit.
 * Montant différent : refusé (utiliser « rejeter »). Référence déjà utilisée : refusé. Sinon l'abonnement est activé ou prolongé.
 */
@Injectable()
export class VerifyPaymentUseCase {
  constructor(private readonly payments: PaymentRepository, private readonly applier: SubscriptionApplier, private readonly support: BillingSupport, private readonly mapper: BillingMapper, private readonly plans: PlanRepository) {}

  async execute(cmd: VerifyCommand): Promise<{ payment: PaymentView; subscription: SubscriptionView }> {
    const payment = await this.payments.find(cmd.paymentId);
    if (!payment) throw new PaymentNotFoundError();
    const reference = cmd.receivedReference.trim();
    if (await this.payments.referenceUsed(reference, payment.id)) throw new ReferenceAlreadyUsedError();
    payment.verify({ receivedAmount: cmd.receivedAmount, receivedReference: reference, receivedAt: cmd.receivedAt ?? null, receivedFrom: cmd.receivedFrom ? this.support.phone(cmd.receivedFrom) : null, note: cmd.note, by: cmd.actorId, now: this.support.now() });
    const sub = await this.applier.applyVerified(payment, cmd.actorId);
    return { payment: this.mapper.payment(payment), subscription: this.mapper.subscription(sub, await this.plans.find(sub.planId)) };
  }
}

@Injectable()
export class RejectPaymentUseCase {
  constructor(private readonly payments: PaymentRepository, private readonly support: BillingSupport, private readonly mapper: BillingMapper) {}
  async execute(input: { paymentId: string; reason: string; actorId: string }): Promise<PaymentView> {
    const p = await this.payments.find(input.paymentId);
    if (!p) throw new PaymentNotFoundError();
    p.reject(input.reason, input.actorId, this.support.now());
    await this.payments.save(p);
    return this.mapper.payment(p);
  }
}

export interface ManualCommand { ownerId: string; planId: string; months: number; method: string; amount?: number; reference?: string | null; note?: string | null; actorId: string }

/** Espèces ou autre moyen : Open Numeric a encaissé, l'abonnement est activé tout de suite (ou prolongé). */
@Injectable()
export class RecordManualPaymentUseCase {
  constructor(private readonly applier: SubscriptionApplier, private readonly subs: SubscriptionRepository, private readonly support: BillingSupport, private readonly mapper: BillingMapper, private readonly plans: PlanRepository, private readonly payments: PaymentRepository) {}

  async execute(cmd: ManualCommand): Promise<{ payment: PaymentView; subscription: SubscriptionView }> {
    const now = this.support.now();
    const quote = await this.support.quote(cmd.planId, cmd.months, cmd.method, { selfService: false });
    if (cmd.reference && (await this.payments.referenceUsed(cmd.reference))) throw new ReferenceAlreadyUsedError();
    const sub = await this.subs.findByOwner(cmd.ownerId);
    const payment = Payment.recordManual({ id: this.support.newId(), ownerId: cmd.ownerId, planId: cmd.planId, months: cmd.months, intent: this.support.intentFor(sub, cmd.planId, now), method: cmd.method, expectedAmount: quote.amount, receivedAmount: cmd.amount ?? quote.amount, reference: cmd.reference ?? null, note: cmd.note ?? null, by: cmd.actorId, now });
    const updated = await this.applier.applyVerified(payment, cmd.actorId);
    return { payment: this.mapper.payment(payment), subscription: this.mapper.subscription(updated, await this.plans.find(updated.planId)) };
  }
}

/** Formule gratuite (prix 0) : le propriétaire l'active seul, une fois, sans paiement. */
@Injectable()
export class ActivateFreePlanUseCase {
  constructor(private readonly subs: SubscriptionRepository, private readonly support: BillingSupport, private readonly mapper: BillingMapper, private readonly uow: UnitOfWork) {}
  async execute(input: { ownerId: string; planId: string }): Promise<SubscriptionView> {
    const plan = await this.support.sellablePlan(input.planId);
    if (plan.props.priceMonthly !== 0) throw new ValidationError('Cette formule est payante');
    if (await this.subs.findByOwner(input.ownerId)) throw new InvalidSubscriptionStateError('Vous avez déjà un abonnement');
    const now = this.support.now();
    const sub = Subscription.start({ id: this.support.newId(), ownerId: input.ownerId, planId: plan.id, days: this.support.daysFor(12), now, by: input.ownerId, note: 'formule gratuite' }, () => this.support.newId());
    sub.announce(now, 'activated', input.ownerId);
    await this.uow.run((tx) => this.subs.save(sub, tx));
    return this.mapper.subscription(sub, plan);
  }
}

@Injectable()
export class ListPaymentsUseCase {
  constructor(private readonly payments: PaymentRepository, private readonly mapper: BillingMapper) {}
  async execute(filter: { status?: PaymentStatus; ownerId?: string }, page: PageRequest): Promise<Page<PaymentView>> {
    const r = await this.payments.search(filter, page);
    return { items: r.items.map((p) => this.mapper.payment(p)), meta: r.meta };
  }
}
