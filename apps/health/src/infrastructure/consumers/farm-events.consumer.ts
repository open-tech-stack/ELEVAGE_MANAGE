import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { FarmEvents, type DomainEvent } from '@elevage/contracts';
import { EventBus } from '@elevage/messaging';
import { CareRepository, IncidentRepository, MortalityRepository } from '../../domain/ports/ports';

/** Garde le carnet de santé cohérent avec la ferme : ferme supprimée = carnet supprimé ; lot supprimé = ses pertes et soins supprimés, ses incidents gardés sans lot. */
@Injectable()
export class FarmEventsConsumer implements OnApplicationBootstrap {
  private readonly logger = new Logger('FarmEventsConsumer');
  constructor(private readonly bus: EventBus, private readonly incidents: IncidentRepository, private readonly mortalities: MortalityRepository, private readonly care: CareRepository) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.bus.subscribe({ group: 'health', types: [FarmEvents.FarmDeleted, FarmEvents.BatchDeleted], handler: (e) => this.handle(e) });
  }

  async handle(event: DomainEvent): Promise<void> {
    const p = event.payload as { farmId?: string; batchId?: string };
    if (event.type === FarmEvents.FarmDeleted && p.farmId) {
      const [a, b, c] = await Promise.all([this.incidents.deleteByFarm(p.farmId), this.mortalities.deleteByFarm(p.farmId), this.care.deleteByFarm(p.farmId)]);
      this.logger.log(`Ferme supprimée : ${a} incident(s), ${b} perte(s), ${c} soin(s) supprimés`);
    } else if (event.type === FarmEvents.BatchDeleted && p.batchId) {
      const [a, b, c] = await Promise.all([this.incidents.detachBatch(p.batchId), this.mortalities.deleteByBatch(p.batchId), this.care.deleteByBatch(p.batchId)]);
      this.logger.log(`Lot supprimé : ${a} incident(s) détaché(s), ${b} perte(s) et ${c} soin(s) supprimés`);
    }
  }
}
