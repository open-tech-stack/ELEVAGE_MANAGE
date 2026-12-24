import { Injectable } from '@nestjs/common';
import type { FeatureKey, PlanLimits } from '@elevage/contracts';
import { Plan } from '../../domain/plan.entity';
import { PaymentMethodRepository, PlanRepository } from '../../domain/ports/repositories';
import { BillingMapper } from '../mappers';
import { BillingSupport } from '../services/billing-support.service';
import { PaymentMethodView, PlanView, QuoteView } from '../views';
import { NotFoundError } from '@elevage/common';
import { PaymentMethodUnavailableError } from '../../domain/errors';

@Injectable()
export class ListPlansUseCase {
  constructor(private readonly plans: PlanRepository, private readonly mapper: BillingMapper) {}
  async execute(opts: { onlyActive: boolean }): Promise<PlanView[]> { return (await this.plans.list({ onlyActive: opts.onlyActive })).map((p) => this.mapper.plan(p)); }
}

export interface UpsertPlanCommand { id: string; name: string; priceMonthly: number; limits: PlanLimits; features: FeatureKey[]; active: boolean; sortOrder: number }

/** Open Numeric crée ou modifie une formule. Le prix change pour les nouvelles demandes ; les paiements déjà déclarés gardent leur montant attendu. */
@Injectable()
export class UpsertPlanUseCase {
  constructor(private readonly plans: PlanRepository, private readonly mapper: BillingMapper) {}
  async execute(cmd: UpsertPlanCommand): Promise<PlanView> {
    Plan.assertValid(cmd);
    const plan = new Plan({ ...cmd });
    await this.plans.save(plan);
    return this.mapper.plan(plan);
  }
}

@Injectable()
export class ListPaymentMethodsUseCase {
  constructor(private readonly methods: PaymentMethodRepository, private readonly support: BillingSupport) {}
  /** Le propriétaire ne voit que les moyens qu'il peut utiliser seul ; la console voit tout. */
  async execute(opts: { selfServiceOnly: boolean }): Promise<Array<PaymentMethodView & { enabled: boolean }>> {
    const all = await this.methods.list();
    return all.filter((m) => !opts.selfServiceOnly || (m.enabled && m.selfService)).map((m) => ({ ...this.support.methodView(m), enabled: m.enabled }));
  }
}

export interface UpdateMethodCommand { code: string; label?: string; enabled?: boolean; merchantNumber?: string | null; ussdTemplate?: string | null; instructions?: string | null }

@Injectable()
export class UpdatePaymentMethodUseCase {
  constructor(private readonly methods: PaymentMethodRepository, private readonly support: BillingSupport) {}
  async execute(cmd: UpdateMethodCommand): Promise<PaymentMethodView & { enabled: boolean }> {
    const current = await this.methods.find(cmd.code);
    if (!current) throw new NotFoundError('Moyen de paiement introuvable', 'PAYMENT_METHOD_NOT_FOUND');
    const { code: _code, ...changes } = cmd;
    void _code;
    const next = { ...current, ...Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined)) };
    if (next.selfService && next.enabled && !next.merchantNumber) throw new PaymentMethodUnavailableError();
    await this.methods.save(next);
    return { ...this.support.methodView(next), enabled: next.enabled };
  }
}

@Injectable()
export class GetQuoteUseCase {
  constructor(private readonly support: BillingSupport) {}
  execute(input: { planId: string; months: number; method: string }): Promise<QuoteView> { return this.support.quote(input.planId, input.months, input.method, { selfService: true }); }
}
