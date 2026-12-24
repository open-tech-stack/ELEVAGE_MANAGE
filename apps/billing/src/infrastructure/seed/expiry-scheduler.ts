import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { BILLING_CONFIG, BillingConfig } from '../../config/billing.config';
import { ScanExpirationsUseCase } from '../../application/use-cases/subscription.use-cases';

/** Lance le contrôle des échéances à intervalle régulier (désactivé si EXPIRY_SCAN_INTERVAL_MS = 0). */
@Injectable()
export class ExpiryScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('ExpiryScheduler');
  private timer?: NodeJS.Timeout;
  constructor(private readonly scan: ScanExpirationsUseCase, @Inject(BILLING_CONFIG) private readonly config: BillingConfig) {}

  onApplicationBootstrap(): void {
    if (!this.config.EXPIRY_SCAN_INTERVAL_MS) return;
    const tick = () => this.scan.execute().then((n) => n && this.logger.log(`${n} abonnement(s) mis à jour`)).catch((e: Error) => this.logger.error(`Contrôle des échéances : ${e.message}`));
    void tick();
    this.timer = setInterval(tick, this.config.EXPIRY_SCAN_INTERVAL_MS);
    this.timer.unref();
  }
  onModuleDestroy(): void { if (this.timer) clearInterval(this.timer); }
}
