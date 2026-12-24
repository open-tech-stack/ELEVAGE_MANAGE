import type { FeatureKey, OwnerAccessState, PlanLimits } from '@elevage/contracts';

export interface PlanView { id: string; name: string; priceMonthly: number; limits: PlanLimits; features: FeatureKey[]; active: boolean; sortOrder: number }

export interface PaymentMethodView { code: string; label: string; selfService: boolean; merchantNumber: string | null; instructions: string | null }

/** Ce que le propriétaire doit faire pour payer : montant exact et code à composer. */
export interface QuoteView {
  plan: PlanView; months: number; amount: number; currency: 'XOF';
  method: PaymentMethodView & { ussd: string | null };
}

export interface PaymentView {
  id: string; ownerId: string; planId: string; months: number; intent: string; method: string; status: string;
  expectedAmount: number; declaredAmount: number | null; payerNumber: string | null; declaredReference: string | null; declaredPaidAt: string | null; submittedAt: string;
  receivedAmount: number | null; receivedReference: string | null; receivedAt: string | null; receivedFrom: string | null; verifiedBy: string | null; verifiedAt: string | null; rejectionReason: string | null; note: string | null;
}

export interface HistoryView { type: string; planId: string | null; note: string | null; actorId: string | null; at: string }

export interface SubscriptionView {
  id: string; ownerId: string; plan: PlanView | null; status: string; locked: boolean; startsAt: string; endsAt: string; daysLeft: number;
  suspendedReason: string | null; terminatedReason: string | null; history?: HistoryView[];
}

/** Situation du propriétaire : sert à l'orienter (choisir une formule, attendre, créer sa ferme, renouveler). */
export interface MySubscriptionView {
  state: OwnerAccessState; locked: boolean; subscription: SubscriptionView | null;
  pendingPayment: PaymentView | null; lastRejectedPayment: PaymentView | null;
  /** Prochaine étape conseillée à l'écran. */
  next: 'choose-plan' | 'wait-verification' | 'create-farm' | 'renew' | 'contact-support';
}
