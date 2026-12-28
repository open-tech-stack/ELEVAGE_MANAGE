import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { FarmEvents, type DomainEvent } from '@elevage/contracts';
import { EventBus } from '@elevage/messaging';
import { MediaRepository, StoragePort } from '../../domain/ports/ports';

/** Ferme supprimée : ses fichiers disparaissent aussi, du stockage comme de la base. */
@Injectable()
export class FarmEventsConsumer implements OnApplicationBootstrap {
  private readonly logger = new Logger('FarmEventsConsumer');
  constructor(private readonly bus: EventBus, private readonly files: MediaRepository, private readonly storage: StoragePort) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.bus.subscribe({ group: 'media', types: [FarmEvents.FarmDeleted], handler: (e) => this.handle(e) });
  }

  async handle(event: DomainEvent): Promise<void> {
    const farmId = (event.payload as { farmId?: string }).farmId;
    if (!farmId) return;
    const keys = await this.files.deleteByFarm(farmId);
    let failed = 0;
    for (const k of keys) await this.storage.delete(k).catch(() => { failed++; });
    this.logger.log(`Ferme supprimée : ${keys.length} fichier(s) retiré(s)${failed ? `, ${failed} à nettoyer à la main dans le stockage` : ''}`);
  }
}
