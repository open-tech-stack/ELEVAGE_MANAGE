import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { Payment } from '../domain/payment.entity';
import { Plan } from '../domain/plan.entity';
import { HistoryEntry, Subscription } from '../domain/subscription.entity';
import { HistoryView, PaymentView, PlanView, SubscriptionView } from './views';

const iso = (d: Date | null) => d?.toISOString() ?? null;

@Injectable()
export class BillingMapper {
  constructor(private readonly clock: Clock) {}
  plan(p: Plan): PlanView { return { ...p.props, limits: { ...p.props.limits }, features: [...p.props.features] }; }
  payment(p: Payment): PaymentView {
    const s = p.snapshot;
    return {
      id: s.id, ownerId: s.ownerId, planId: s.planId, months: s.months, intent: s.intent, method: s.method, status: s.status, expectedAmount: s.expectedAmount, declaredAmount: s.declaredAmount,
      payerNumber: s.payerNumber, declaredReference: s.declaredReference, declaredPaidAt: iso(s.declaredPaidAt), submittedAt: s.submittedAt.toISOString(),
      receivedAmount: s.receivedAmount, receivedReference: s.receivedReference, receivedAt: iso(s.receivedAt), receivedFrom: s.receivedFrom, verifiedBy: s.verifiedBy, verifiedAt: iso(s.verifiedAt),
      rejectionReason: s.rejectionReason, note: s.note,
    };
  }
  history(h: HistoryEntry): HistoryView { return { type: h.type, planId: h.planId, note: h.note, actorId: h.actorId, at: h.at.toISOString() }; }
  subscription(s: Subscription, plan: Plan | null, history?: HistoryEntry[]): SubscriptionView {
    const now = this.clock.now(); const p = s.snapshot;
    return {
      id: p.id, ownerId: p.ownerId, plan: plan ? this.plan(plan) : null, status: s.effectiveStatus(now), locked: s.isLocked(now), startsAt: p.startsAt.toISOString(), endsAt: p.endsAt.toISOString(),
      daysLeft: s.daysLeft(now), suspendedReason: p.suspendedReason, terminatedReason: p.terminatedReason, history: history?.map((h) => this.history(h)),
    };
  }
}
