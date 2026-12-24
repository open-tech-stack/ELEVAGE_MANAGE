import { DynamicModule, Global, Module, OnApplicationShutdown, Provider } from '@nestjs/common';
import { EventBus } from './event-bus';
import { InMemoryEventBus } from './in-memory-event-bus';
import { RedisStreamsEventBus } from './redis-streams-event-bus';
import { OUTBOX_OPTIONS, OutboxOptions, OutboxRelay } from './outbox';

export interface MessagingOptions { driver: 'memory' | 'redis'; redisUrl?: string }

class BusShutdown implements OnApplicationShutdown {
  constructor(private readonly bus: EventBus) {}
  onApplicationShutdown() { return this.bus.close(); }
}

/** Fournit le bus d'événements à tout le service (choix du pilote par configuration). */
@Global()
@Module({})
export class MessagingModule {
  static forRoot(opts: MessagingOptions): DynamicModule {
    return {
      module: MessagingModule,
      providers: [
        { provide: EventBus, useFactory: () => (opts.driver === 'redis' ? new RedisStreamsEventBus({ url: opts.redisUrl ?? 'redis://localhost:6379' }) : new InMemoryEventBus()) },
        { provide: BusShutdown, inject: [EventBus], useFactory: (b: EventBus) => new BusShutdown(b) },
      ],
      exports: [EventBus],
    };
  }
}

/**
 * Relais d'outbox : à ajouter aux providers du module du service, qui fournit lui-même son OutboxStore (sa base).
 * `intervalMs: 0` désactive la publication automatique (tests).
 */
export function outboxProviders(opts: Partial<OutboxOptions> = {}): Provider[] {
  return [{ provide: OUTBOX_OPTIONS, useValue: { intervalMs: 1000, batchSize: 50, lockSeconds: 30, ...opts } }, OutboxRelay];
}
