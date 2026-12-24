import type { DomainEvent } from '@elevage/contracts';

export type EventHandler<E extends DomainEvent = DomainEvent> = (event: E) => Promise<void>;

export interface Subscription {
  /** Types d'événements écoutés ; « * » pour tous. */
  types: string[];
  /** Groupe de consommateurs : un service = un groupe, chaque événement est traité une fois par groupe. */
  group: string;
  handler: EventHandler;
}

/** Port du bus d'événements. L'implémentation (mémoire, Redis Streams, plus tard Kafka) se choisit par configuration. */
export abstract class EventBus {
  abstract publish(event: DomainEvent): Promise<void>;
  abstract subscribe(sub: Subscription): Promise<void>;
  abstract close(): Promise<void>;
}
