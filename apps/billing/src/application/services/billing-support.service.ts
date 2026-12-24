import { Inject, Injectable } from '@nestjs/common';
import { Clock, IdGenerator, PhoneNumber, PhoneRules } from '@elevage/common';
import { BILLING_CONFIG, BillingConfig } from '../../config/billing.config';
import { PaymentIntent } from '../../domain/payment.entity';
import { PaymentMethodUnavailableError, PlanInactiveError, PlanNotFoundError } from '../../domain/errors';
import { Plan } from '../../domain/plan.entity';
import { PaymentMethodRecord, PaymentMethodRepository, PlanRepository } from '../../domain/ports/repositories';
import { Subscription } from '../../domain/subscription.entity';
import { PaymentMethodView, QuoteView } from '../views';
import { BillingMapper } from '../mappers';
import { ValidationError } from '@elevage/common';

/** Règles partagées par plusieurs cas d'usage : formule vendable, moyen de paiement, durée, calcul du montant, intention du paiement. */
@Injectable()
export class BillingSupport {
  constructor(
    private readonly plans: PlanRepository, private readonly methods: PaymentMethodRepository, private readonly mapper: BillingMapper,
    private readonly ids: IdGenerator, private readonly clock: Clock, @Inject(BILLING_CONFIG) readonly config: BillingConfig,
  ) {}

  newId(): string { return this.ids.next(); }
  now(): Date { return this.clock.now(); }
  daysFor(months: number): number { return months * this.config.DAYS_PER_MONTH; }
  phoneRules(): PhoneRules { return { defaultCountryCode: this.config.DEFAULT_COUNTRY_CODE, nationalLength: this.config.PHONE_NATIONAL_LENGTH }; }
  phone(raw: string): string { return PhoneNumber.parse(raw, this.phoneRules()).value; }

  assertMonths(months: number): void {
    if (!Number.isInteger(months) || months < 1 || months > this.config.MAX_MONTHS_PER_PAYMENT) throw new ValidationError(`La durée doit être de 1 à ${this.config.MAX_MONTHS_PER_PAYMENT} mois`);
  }
  async sellablePlan(id: string): Promise<Plan> {
    const plan = await this.plans.find(id);
    if (!plan) throw new PlanNotFoundError();
    if (!plan.active) throw new PlanInactiveError();
    return plan;
  }
  async plan(id: string): Promise<Plan> { const p = await this.plans.find(id); if (!p) throw new PlanNotFoundError(); return p; }
  async method(code: string, opts: { selfService?: boolean } = {}): Promise<PaymentMethodRecord> {
    const m = await this.methods.find(code);
    if (!m || !m.enabled || (opts.selfService !== undefined && m.selfService !== opts.selfService)) throw new PaymentMethodUnavailableError();
    return m;
  }

  methodView(m: PaymentMethodRecord): PaymentMethodView { return { code: m.code, label: m.label, selfService: m.selfService, merchantNumber: m.merchantNumber, instructions: m.instructions }; }

  /** Code à composer : `*144*10*{merchant}*{amount}#` avec le montant exact. */
  ussd(m: PaymentMethodRecord, amount: number): string | null {
    return m.ussdTemplate ? m.ussdTemplate.replace('{merchant}', m.merchantNumber ?? '').replace('{amount}', String(amount)) : null;
  }

  async quote(planId: string, months: number, methodCode: string, opts: { selfService?: boolean } = {}): Promise<QuoteView> {
    this.assertMonths(months);
    const plan = await this.sellablePlan(planId);
    const method = await this.method(methodCode, opts);
    const amount = plan.priceFor(months);
    return { plan: this.mapper.plan(plan), months, amount, currency: 'XOF', method: { ...this.methodView(method), ussd: this.ussd(method, amount) } };
  }

  /** Nouvel abonnement, renouvellement ou changement de formule, selon la situation du propriétaire. */
  intentFor(sub: Subscription | null, planId: string, now: Date): PaymentIntent {
    if (!sub || sub.snapshot.status === 'TERMINATED') return 'NEW';
    return sub.planId === planId || sub.effectiveStatus(now) !== 'ACTIVE' ? 'RENEW' : 'CHANGE';
  }
}
