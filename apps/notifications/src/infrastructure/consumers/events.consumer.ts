import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import type { DomainEvent } from '@elevage/contracts';
import { EventBus } from '@elevage/messaging';
import { EventNotifier } from '../../application/services/event-notifier.service';
import { HANDLED_EVENTS } from '../../domain/templates';

/** Écoute les événements des autres services et prévient les personnes concernées. */
@Injectable()
export class EventsConsumer implements OnApplicationBootstrap {
  constructor(private readonly bus: EventBus, private readonly notifier: EventNotifier) {}
  async onApplicationBootstrap(): Promise<void> { await this.bus.subscribe({ group: 'notifications', types: [...HANDLED_EVENTS], handler: (e) => this.handle(e) }); }
  async handle(event: DomainEvent): Promise<void> { await this.notifier.handle(event); }
}
