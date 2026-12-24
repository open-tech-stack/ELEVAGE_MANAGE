import { BillingEvents, OwnerAccessState, SubscriptionStatus } from '@elevage/contracts';
import type { DomainFact } from './domain-fact';
import { InvalidSubscriptionStateError } from './errors';

export interface SubscriptionProps {
  id: string; ownerId: string; planId: string; status: SubscriptionStatus; startsAt: Date; endsAt: Date;
  suspendedReason: string | null; terminatedReason: string | null; expiringNotifiedAt: Date | null; expiredNotifiedAt: Date | null; createdAt: Date; updatedAt: Date;
}
export interface HistoryEntry { id: string; type: string; planId: string | null; note: string | null; actorId: string | null; at: Date }

const DAY = 86_400_000;

/** Abonnement d'un propriétaire (couvre toutes ses fermes). Toutes les transitions d'état et leur historique sont ici. */
export class Subscription {
  private facts: DomainFact[] = [];
  private newHistory: HistoryEntry[] = [];
  private constructor(private props: SubscriptionProps, private readonly idGen: () => string) {}

  static restore(p: SubscriptionProps, idGen: () => string): Subscription { return new Subscription({ ...p }, idGen); }

  static start(i: { id: string; ownerId: string; planId: string; days: number; now: Date; by: string | null; note?: string | null }, idGen: () => string): Subscription {
    const s = new Subscription({
      id: i.id, ownerId: i.ownerId, planId: i.planId, status: 'ACTIVE', startsAt: i.now, endsAt: new Date(i.now.getTime() + i.days * DAY),
      suspendedReason: null, terminatedReason: null, expiringNotifiedAt: null, expiredNotifiedAt: null, createdAt: i.now, updatedAt: i.now,
    }, idGen);
    s.record('activated', i.now, i.by, i.planId, i.note ?? null);
    return s;
  }

  get id() { return this.props.id; }
  get ownerId() { return this.props.ownerId; }
  get planId() { return this.props.planId; }
  get snapshot(): Readonly<SubscriptionProps> { return this.props; }
  get history(): HistoryEntry[] { return this.newHistory; }

  /** L'abonnement actif dont la date de fin est passée est expiré, même si le contrôle périodique n'a pas encore tourné. */
  effectiveStatus(now: Date): SubscriptionStatus {
    return this.props.status === 'ACTIVE' && this.props.endsAt <= now ? 'EXPIRED' : this.props.status;
  }
  isLocked(now: Date): boolean { return this.effectiveStatus(now) !== 'ACTIVE'; }
  daysLeft(now: Date): number { return Math.max(0, Math.ceil((this.props.endsAt.getTime() - now.getTime()) / DAY)); }

  /** Un paiement vérifié : renouvellement (la durée s'ajoute à la fin actuelle si l'abonnement court encore) ou changement de formule. */
  applyPayment(i: { planId: string; days: number; now: Date; by: string; paymentId: string }): void {
    if (this.props.status === 'SUSPENDED') throw new InvalidSubscriptionStateError('Abonnement suspendu : reprenez-le avant d\u2019appliquer un paiement');
    const running = this.effectiveStatus(i.now) === 'ACTIVE';
    const base = running ? this.props.endsAt : i.now;
    if (!running) this.props.startsAt = i.now;
    const planChanged = i.planId !== this.props.planId;
    this.props.planId = i.planId;
    this.props.status = 'ACTIVE';
    this.props.endsAt = new Date(base.getTime() + i.days * DAY);
    this.props.terminatedReason = null; this.props.expiredNotifiedAt = null; this.props.expiringNotifiedAt = null;
    this.touch(i.now);
    this.record(planChanged ? 'plan-changed' : running ? 'renewed' : 'reactivated', i.now, i.by, i.planId, `paiement ${i.paymentId}`);
    this.changed(i.now, planChanged ? 'plan-changed' : 'renewed', i.by);
  }

  extend(days: number, note: string | null, by: string, now: Date): void {
    if (this.props.status === 'TERMINATED') throw new InvalidSubscriptionStateError('Abonnement résilié : créez un nouvel abonnement');
    const running = this.effectiveStatus(now) === 'ACTIVE' || this.props.status === 'SUSPENDED';
    const base = running ? this.props.endsAt : now;
    this.props.endsAt = new Date(base.getTime() + days * DAY);
    if (this.props.status === 'EXPIRED' || (this.props.status === 'ACTIVE' && !running)) this.props.status = 'ACTIVE';
    this.props.expiringNotifiedAt = null; this.props.expiredNotifiedAt = null;
    this.touch(now);
    this.record('extended', now, by, this.props.planId, note ? `+${days} j : ${note}` : `+${days} j`);
    this.changed(now, 'extended', by, note);
  }

  changePlan(planId: string, note: string | null, by: string, now: Date): void {
    if (this.props.status === 'TERMINATED') throw new InvalidSubscriptionStateError('Abonnement résilié');
    this.props.planId = planId;
    this.touch(now);
    this.record('plan-changed', now, by, planId, note);
    this.changed(now, 'plan-changed', by, note);
  }

  suspend(reason: string, by: string, now: Date): void {
    if (this.effectiveStatus(now) !== 'ACTIVE') throw new InvalidSubscriptionStateError('Seul un abonnement actif peut être suspendu');
    this.props.status = 'SUSPENDED'; this.props.suspendedReason = reason.trim();
    this.touch(now);
    this.record('suspended', now, by, this.props.planId, reason);
    this.changed(now, 'suspended', by, reason);
  }

  resume(by: string, now: Date): void {
    if (this.props.status !== 'SUSPENDED') throw new InvalidSubscriptionStateError('Cet abonnement n\u2019est pas suspendu');
    this.props.status = 'ACTIVE'; this.props.suspendedReason = null;
    this.touch(now);
    this.record('resumed', now, by, this.props.planId, null);
    this.changed(now, 'resumed', by);
  }

  terminate(reason: string, by: string, now: Date): void {
    if (this.props.status === 'TERMINATED') throw new InvalidSubscriptionStateError('Déjà résilié');
    this.props.status = 'TERMINATED'; this.props.terminatedReason = reason.trim();
    this.touch(now);
    this.record('terminated', now, by, this.props.planId, reason);
    this.changed(now, 'terminated', by, reason);
  }

  /** Contrôle périodique : passe en « expiré » et prévient une seule fois, rappelle avant l'échéance une seule fois. */
  scan(now: Date, noticeDays: number): void {
    if (this.props.status !== 'ACTIVE') return;
    if (this.props.endsAt <= now) {
      if (this.props.expiredNotifiedAt) return;
      this.props.status = 'EXPIRED'; this.props.expiredNotifiedAt = now;
      this.touch(now);
      this.record('expired', now, null, this.props.planId, null);
      this.facts.push({ type: BillingEvents.SubscriptionExpired, payload: { ownerId: this.ownerId, planId: this.planId, endsAt: this.props.endsAt.toISOString() }, actorId: null });
      this.changed(now, 'expired', null);
    } else if (!this.props.expiringNotifiedAt && this.props.endsAt.getTime() - now.getTime() <= noticeDays * DAY) {
      this.props.expiringNotifiedAt = now;
      this.touch(now);
      this.facts.push({ type: BillingEvents.SubscriptionExpiring, payload: { ownerId: this.ownerId, planId: this.planId, endsAt: this.props.endsAt.toISOString(), daysLeft: this.daysLeft(now) }, actorId: null });
    }
  }

  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }
  pullHistory(): HistoryEntry[] { const h = this.newHistory; this.newHistory = []; return h; }

  /** Publié à chaque changement : le service farms (verrou, limites) et notifications (message au propriétaire) s'y abonnent. */
  announce(now: Date, reason: string, by: string | null, note?: string | null): void { this.changed(now, reason, by, note); }

  private changed(now: Date, reason: string, by: string | null, note?: string | null) {
    const state = this.effectiveStatus(now) as OwnerAccessState;
    this.facts.push({ type: BillingEvents.SubscriptionChanged, payload: { ownerId: this.ownerId, state, locked: this.isLocked(now), planId: this.planId, endsAt: this.props.endsAt.toISOString(), reason, note: note ?? null }, actorId: by });
  }
  private record(type: string, at: Date, actorId: string | null, planId: string | null, note: string | null) { this.newHistory.push({ id: this.idGen(), type, planId, note, actorId, at }); }
  private touch(now: Date) { this.props.updatedAt = now; }
}
