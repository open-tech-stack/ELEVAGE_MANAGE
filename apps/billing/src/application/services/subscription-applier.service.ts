import { Injectable } from '@nestjs/common';
import { Payment } from '../../domain/payment.entity';
import { PaymentRepository, SubscriptionRepository, UnitOfWork } from '../../domain/ports/repositories';
import { Subscription } from '../../domain/subscription.entity';
import { BillingSupport } from './billing-support.service';

/** Applique un paiement vérifié à l'abonnement du propriétaire (création, renouvellement ou changement de formule) en une seule transaction. */
@Injectable()
export class SubscriptionApplier {
  constructor(private readonly payments: PaymentRepository, private readonly subs: SubscriptionRepository, private readonly uow: UnitOfWork, private readonly support: BillingSupport) {}

  async applyVerified(payment: Payment, by: string): Promise<Subscription> {
    const now = this.support.now();
    const days = this.support.daysFor(payment.months);
    const idGen = () => this.support.newId();
    return this.uow.run(async (tx) => {
      let sub = await this.subs.findByOwner(payment.ownerId);
      if (!sub) {
        sub = Subscription.start({ id: this.support.newId(), ownerId: payment.ownerId, planId: payment.planId, days, now, by, note: `paiement ${payment.id}` }, idGen);
        sub.announce(now, 'activated', by);
      } else sub.applyPayment({ planId: payment.planId, days, now, by, paymentId: payment.id });
      await this.payments.save(payment, tx);
      await this.subs.save(sub, tx);
      return sub;
    });
  }
}
