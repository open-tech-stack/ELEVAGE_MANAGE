import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { IdGenerator } from '@elevage/common';
import type { DomainEvent } from '@elevage/contracts';
import { EventBus } from '@elevage/messaging';
import { recordFor } from '../../domain/activity';
import { ActivityRepository } from '../../domain/ports/ports';

/** Écoute tous les événements : journal d'audit et compteurs. Ne produit aucun événement. */
@Injectable()
export class EventsConsumer implements OnApplicationBootstrap {
  constructor(private readonly bus: EventBus, private readonly repo: ActivityRepository, private readonly ids: IdGenerator) {}
  async onApplicationBootstrap(): Promise<void> { await this.bus.subscribe({ group: 'analytics', types: ['*'], handler: (e) => this.handle(e) }); }
  async handle(event: DomainEvent): Promise<void> { await this.repo.record(recordFor(event), this.ids.next()); }
}
