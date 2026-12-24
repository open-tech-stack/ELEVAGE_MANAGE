import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import type { FeatureKey, PlanLimits } from '@elevage/contracts';
import { BILLING_CONFIG, BillingConfig } from '../../config/billing.config';
import { Plan } from '../../domain/plan.entity';
import { PaymentMethodRepository, PlanRepository } from '../../domain/ports/repositories';

const lim = (farms: number, supervisors: number, agents: number, batches: number, aiQuota: number): PlanLimits => ({ farms, supervisors, agents, batches, aiQuota });
const ALL: FeatureKey[] = ['assistant', 'finance', 'simulator', 'payroll', 'reports', 'partners', 'exports'];

/** Formules du frontend. Modifiables ensuite depuis la console ; ce seed ne s'exécute que si aucune formule n'existe. */
export const DEFAULT_PLANS: Plan[] = [
  new Plan({ id: 'discovery', name: 'Découverte', priceMonthly: 0, limits: lim(1, 0, 1, 1, 10), features: ['assistant'], active: true, sortOrder: 1 }),
  new Plan({ id: 'standard', name: 'Standard', priceMonthly: 5000, limits: lim(1, 1, 3, 3, 60), features: ['assistant', 'finance', 'simulator', 'reports', 'partners'], active: true, sortOrder: 2 }),
  new Plan({ id: 'pro', name: 'Pro', priceMonthly: 12000, limits: lim(2, 3, 10, 10, 200), features: ALL, active: true, sortOrder: 3 }),
  new Plan({ id: 'business', name: 'Business', priceMonthly: 30000, limits: lim(10, 20, 60, 100, 600), features: ALL, active: true, sortOrder: 4 }),
];

@Injectable()
export class DefaultCatalogSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger('Catalog');
  constructor(private readonly plans: PlanRepository, private readonly methods: PaymentMethodRepository, @Inject(BILLING_CONFIG) private readonly config: BillingConfig) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.SEED_DEFAULT_PLANS) return;
    if ((await this.plans.count()) === 0) { for (const p of DEFAULT_PLANS) await this.plans.save(p); this.logger.log('Formules par défaut créées'); }
    const defaults = [
      { code: 'ORANGE_MONEY', label: 'Orange Money', enabled: true, selfService: true, merchantNumber: this.config.ORANGE_MONEY_MERCHANT_NUMBER, ussdTemplate: this.config.ORANGE_MONEY_USSD_TEMPLATE, instructions: 'Composez le code, validez, puis saisissez ici le numéro utilisé et le montant exact.' },
      { code: 'CASH', label: 'Espèces', enabled: true, selfService: false, merchantNumber: null, ussdTemplate: null, instructions: 'Paiement remis à Open Numeric : l\u2019abonnement est activé par notre équipe.' },
      { code: 'OTHER', label: 'Autre moyen', enabled: true, selfService: false, merchantNumber: null, ussdTemplate: null, instructions: null },
    ];
    for (const m of defaults) if (!(await this.methods.find(m.code))) await this.methods.save(m);
  }
}
