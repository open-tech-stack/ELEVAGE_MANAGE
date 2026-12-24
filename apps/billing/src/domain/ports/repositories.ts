import type { Page, PlanLimits, FeatureKey } from '@elevage/contracts';
import type { Payment, PaymentStatus } from '../payment.entity';
import type { Plan } from '../plan.entity';
import type { HistoryEntry, Subscription } from '../subscription.entity';

/** Contexte de transaction opaque : seul l'adaptateur de base sait ce qu'il contient. */
export type TxContext = unknown;
export abstract class UnitOfWork { abstract run<T>(work: (tx: TxContext) => Promise<T>): Promise<T> }

export interface PageRequest { page: number; pageSize: number }

export abstract class PlanRepository {
  abstract list(opts?: { onlyActive?: boolean }): Promise<Plan[]>;
  abstract find(id: string): Promise<Plan | null>;
  abstract save(plan: Plan): Promise<void>;
  abstract count(): Promise<number>;
}

export interface PaymentMethodRecord { code: string; label: string; enabled: boolean; selfService: boolean; merchantNumber: string | null; ussdTemplate: string | null; instructions: string | null }
export abstract class PaymentMethodRepository {
  abstract list(): Promise<PaymentMethodRecord[]>;
  abstract find(code: string): Promise<PaymentMethodRecord | null>;
  abstract save(m: PaymentMethodRecord): Promise<void>;
}

export interface PaymentFilter { status?: PaymentStatus; ownerId?: string }
export abstract class PaymentRepository {
  abstract find(id: string): Promise<Payment | null>;
  abstract findOpenByOwner(ownerId: string): Promise<Payment | null>;
  abstract referenceUsed(reference: string, exceptPaymentId?: string): Promise<boolean>;
  abstract lastRejected(ownerId: string): Promise<Payment | null>;
  abstract search(filter: PaymentFilter, page: PageRequest): Promise<Page<Payment>>;
  /** Écrit le paiement et ses événements (outbox) dans la transaction fournie. */
  abstract save(payment: Payment, tx?: TxContext): Promise<void>;
}

export interface SubscriptionFilter { status?: string; planId?: string }
export abstract class SubscriptionRepository {
  abstract findByOwner(ownerId: string): Promise<Subscription | null>;
  abstract history(subscriptionId: string, limit: number): Promise<HistoryEntry[]>;
  abstract search(filter: SubscriptionFilter, page: PageRequest): Promise<Page<Subscription>>;
  /** Abonnements actifs à contrôler (échus ou proches de l'échéance). */
  abstract dueForScan(horizon: Date, limit: number): Promise<Subscription[]>;
  /** Écrit l'abonnement, son historique nouveau et ses événements dans la transaction fournie. */
  abstract save(subscription: Subscription, tx?: TxContext): Promise<void>;
}
export type { PlanLimits, FeatureKey };
