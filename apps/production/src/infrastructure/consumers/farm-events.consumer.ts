import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { FarmEvents, type DomainEvent } from '@elevage/contracts';
import { EventBus } from '@elevage/messaging';
import { BatchEventRepository, ProtocolApplicationRepository, StockRepository } from '../../domain/ports/ports';

/** Garde la production cohérente avec la ferme : ferme supprimée = journal, stock et protocoles supprimés ; lot supprimé = son journal supprimé. */
@Injectable()
export class FarmEventsConsumer implements OnApplicationBootstrap {
  private readonly logger = new Logger('FarmEventsConsumer');
  constructor(private readonly bus: EventBus, private readonly events: BatchEventRepository, private readonly stock: StockRepository, private readonly protocols: ProtocolApplicationRepository) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.bus.subscribe({ group: 'production', types: [FarmEvents.FarmDeleted, FarmEvents.BatchDeleted], handler: (e) => this.handle(e) });
  }

  async handle(event: DomainEvent): Promise<void> {
    const p = event.payload as { farmId?: string; batchId?: string };
    if (event.type === FarmEvents.FarmDeleted && p.farmId) {
      const [a, b, c] = await Promise.all([this.events.deleteByFarm(p.farmId), this.stock.deleteByFarm(p.farmId), this.protocols.deleteByFarm(p.farmId)]);
      this.logger.log(`Ferme supprimée : ${a} ligne(s) de journal, ${b} article(s) de stock, ${c} protocole(s) supprimés`);
    } else if (event.type === FarmEvents.BatchDeleted && p.batchId) {
      const [a, b] = await Promise.all([this.events.deleteByBatch(p.batchId), this.protocols.deleteByBatch(p.batchId)]);
      this.logger.log(`Lot supprimé : ${a} ligne(s) de journal et ${b} protocole supprimés`);
    }
  }
}
