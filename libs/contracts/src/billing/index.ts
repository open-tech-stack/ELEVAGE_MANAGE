import type { DomainEvent } from '../events/domain-event';

export const Currency = 'XOF';

/** Fonctions activables par formule. Ajouter une fonction = ajouter une clé ici, puis la cocher dans la console. */
export const FeatureKey = {
  Assistant: 'assistant', Finance: 'finance', Simulator: 'simulator', Payroll: 'payroll', Reports: 'reports', Partners: 'partners', Exports: 'exports',
} as const;
export type FeatureKey = (typeof FeatureKey)[keyof typeof FeatureKey];

export interface PlanLimits { farms: number; supervisors: number; agents: number; batches: number; aiQuota: number }

export const SubscriptionStatus = { Active: 'ACTIVE', Suspended: 'SUSPENDED', Terminated: 'TERMINATED', Expired: 'EXPIRED' } as const;
export type SubscriptionStatus = (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

/** Situation d'un propriétaire vis-à-vis de l'abonnement, telle que la voient les autres services. */
export const OwnerAccessState = { None: 'NONE', Pending: 'PENDING', ...SubscriptionStatus } as const;
export type OwnerAccessState = (typeof OwnerAccessState)[keyof typeof OwnerAccessState];

export interface Entitlements {
  ownerId: string;
  state: OwnerAccessState;
  /** Vrai : fermes en lecture seule, création interdite. */
  locked: boolean;
  plan: { id: string; name: string; limits: PlanLimits; features: FeatureKey[] } | null;
  endsAt: string | null;
}

export const PaymentMethodCode = { OrangeMoney: 'ORANGE_MONEY', Cash: 'CASH', Other: 'OTHER' } as const;
export type PaymentMethodCode = (typeof PaymentMethodCode)[keyof typeof PaymentMethodCode];

export const BillingEvents = {
  PaymentSubmitted: 'billing.payment.submitted',
  PaymentVerified: 'billing.payment.verified',
  PaymentRejected: 'billing.payment.rejected',
  SubscriptionChanged: 'billing.subscription.changed',
  SubscriptionExpiring: 'billing.subscription.expiring',
  SubscriptionExpired: 'billing.subscription.expired',
} as const;

export type SubscriptionChangedEvent = DomainEvent<typeof BillingEvents.SubscriptionChanged, {
  ownerId: string; state: OwnerAccessState; locked: boolean; planId: string | null; endsAt: string | null; reason: string; note?: string | null;
}>;
