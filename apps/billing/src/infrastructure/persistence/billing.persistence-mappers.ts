import type { FeatureKey, PlanLimits } from '@elevage/contracts';
import { Payment } from '../../domain/payment.entity';
import { Plan } from '../../domain/plan.entity';
import { HistoryEntry, Subscription } from '../../domain/subscription.entity';
import type { Payment as PaymentRow, Plan as PlanRow, Subscription as SubRow, SubscriptionEvent as EventRow } from '../prisma/generated/client';

export const PlanMapper = {
  toDomain: (r: PlanRow): Plan => new Plan({ id: r.id, name: r.name, priceMonthly: r.priceMonthly, limits: r.limits as unknown as PlanLimits, features: r.features as unknown as FeatureKey[], active: r.active, sortOrder: r.sortOrder }),
  toRow: (p: Plan) => ({ id: p.id, name: p.props.name, priceMonthly: p.props.priceMonthly, limits: p.props.limits as object, features: p.props.features as unknown as string[], active: p.props.active, sortOrder: p.props.sortOrder }),
};

export const PaymentMapper = {
  toDomain: (r: PaymentRow): Payment => Payment.restore({
    id: r.id, ownerId: r.ownerId, planId: r.planId, months: r.months, intent: r.intent, method: r.method, status: r.status, expectedAmount: r.expectedAmount,
    declaredAmount: r.declaredAmount, payerNumber: r.payerNumber, declaredReference: r.declaredReference, declaredPaidAt: r.declaredPaidAt, submittedAt: r.submittedAt,
    receivedAmount: r.receivedAmount, receivedReference: r.receivedReference, receivedAt: r.receivedAt, receivedFrom: r.receivedFrom, verifiedBy: r.verifiedBy, verifiedAt: r.verifiedAt,
    rejectionReason: r.rejectionReason, note: r.note, createdAt: r.createdAt, updatedAt: r.updatedAt,
  }),
  toRow: (p: Payment) => ({ ...p.snapshot }),
};

export const SubscriptionMapper = {
  toDomain: (r: SubRow, idGen: () => string): Subscription => Subscription.restore({
    id: r.id, ownerId: r.ownerId, planId: r.planId, status: r.status, startsAt: r.startsAt, endsAt: r.endsAt, suspendedReason: r.suspendedReason, terminatedReason: r.terminatedReason,
    expiringNotifiedAt: r.expiringNotifiedAt, expiredNotifiedAt: r.expiredNotifiedAt, createdAt: r.createdAt, updatedAt: r.updatedAt,
  }, idGen),
  toRow: (s: Subscription) => ({ ...s.snapshot }),
  history: (e: EventRow): HistoryEntry => ({ id: e.id, type: e.type, planId: e.planId, note: e.note, actorId: e.actorId, at: e.at }),
};
