import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { FarmEvents, type DomainEvent } from '@elevage/contracts';
import { EventBus } from '@elevage/messaging';
import { ExpenseRepository, PayrollRepository, SaleRepository } from '../../domain/ports/ports';

/** Ferme supprimée : ses comptes sont supprimés. Lot supprimé : l'argent reste, les lignes perdent seulement leur lot. */
@Injectable()
export class FarmEventsConsumer implements OnApplicationBootstrap {
  private readonly logger = new Logger('FarmEventsConsumer');
  constructor(private readonly bus: EventBus, private readonly expenses: ExpenseRepository, private readonly sales: SaleRepository, private readonly payroll: PayrollRepository) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.bus.subscribe({ group: 'finance', types: [FarmEvents.FarmDeleted, FarmEvents.BatchDeleted], handler: (e) => this.handle(e) });
  }

  async handle(event: DomainEvent): Promise<void> {
    const p = event.payload as { farmId?: string; batchId?: string };
    if (event.type === FarmEvents.FarmDeleted && p.farmId) {
      const [a, b, c] = await Promise.all([this.expenses.deleteByFarm(p.farmId), this.sales.deleteByFarm(p.farmId), this.payroll.deleteByFarm(p.farmId)]);
      this.logger.log(`Ferme supprimée : ${a} dépense(s), ${b} vente(s), ${c} ligne(s) de paie supprimées`);
    } else if (event.type === FarmEvents.BatchDeleted && p.batchId) {
      const [a, b] = await Promise.all([this.expenses.detachBatch(p.batchId), this.sales.detachBatch(p.batchId)]);
      this.logger.log(`Lot supprimé : ${a} dépense(s) et ${b} vente(s) détachées`);
    }
  }
}
