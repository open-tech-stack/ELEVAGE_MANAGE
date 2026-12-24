import { describe, expect, it } from 'vitest';
import type { DomainEvent } from '@elevage/contracts';
import { InMemoryEventBus } from './in-memory-event-bus';
import { OutboxRecord, OutboxRelay, OutboxStore } from './outbox';

const ev = (type: string): DomainEvent => ({ id: type, type, version: 1, occurredAt: new Date().toISOString(), farmId: null, actorId: null, payload: {} });

class FakeStore extends OutboxStore {
  published: string[] = []; failed: string[] = [];
  constructor(private rows: OutboxRecord[]) { super(); }
  async claimBatch() { const r = this.rows; this.rows = []; return r; }
  async markPublished(ids: string[]) { this.published.push(...ids); }
  async markFailed(id: string) { this.failed.push(id); }
}

describe('bus d\u2019événements et outbox', () => {
  it('distribue par type, un traitement par groupe, un échec ne bloque pas les autres', async () => {
    const bus = new InMemoryEventBus(); const got: string[] = [];
    await bus.subscribe({ types: ['a'], group: 'g1', handler: async (e) => { got.push(`g1:${e.type}`); } });
    await bus.subscribe({ types: ['a'], group: 'g2', handler: async () => { throw new Error('boom'); } });
    await bus.subscribe({ types: ['*'], group: 'g3', handler: async (e) => { got.push(`g3:${e.type}`); } });
    await bus.publish(ev('a')); await bus.publish(ev('b'));
    expect(got.sort()).toEqual(['g1:a', 'g3:a', 'g3:b']);
  });

  it('le relais publie, marque publié, et marque en échec sans perdre les autres', async () => {
    const good = ev('ok'); const bad = ev('ko');
    const store = new FakeStore([{ id: 'ok', event: good, attempts: 1 }, { id: 'ko', event: bad, attempts: 1 }]);
    const bus = new InMemoryEventBus();
    const publish = bus.publish.bind(bus);
    bus.publish = async (e) => { if (e.type === 'ko') throw new Error('bus indisponible'); return publish(e); };
    const relay = new OutboxRelay(store, bus, { intervalMs: 0, batchSize: 10, lockSeconds: 30 });
    expect(await relay.flush()).toBe(1);
    expect(store.published).toEqual(['ok']);
    expect(store.failed).toEqual(['ko']);
  });
});
