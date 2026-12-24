import type { DomainEvent } from '@elevage/contracts';
import { EventBus, Subscription } from './event-bus';

/** Tests et exécution dans un seul processus. Un échec de traitement n'empêche pas les autres abonnés. */
export class InMemoryEventBus extends EventBus {
  readonly published: DomainEvent[] = [];
  private subs: Subscription[] = [];
  async publish(event: DomainEvent): Promise<void> {
    this.published.push(event);
    const byGroup = new Map<string, Subscription>();
    for (const s of this.subs) if ((s.types.includes('*') || s.types.includes(event.type)) && !byGroup.has(s.group + s.types.join())) byGroup.set(s.group + s.types.join(), s);
    await Promise.allSettled([...byGroup.values()].map((s) => s.handler(event)));
  }
  async subscribe(sub: Subscription): Promise<void> { this.subs.push(sub); }
  async close(): Promise<void> { this.subs = []; }
}
