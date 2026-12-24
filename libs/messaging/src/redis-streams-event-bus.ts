import { Logger } from '@nestjs/common';
import Redis from 'ioredis';
import type { DomainEvent } from '@elevage/contracts';
import { EventBus, Subscription } from './event-bus';

export interface RedisBusOptions { url: string; stream?: string; maxLen?: number; maxDeliveries?: number; blockMs?: number }

/**
 * Redis Streams : événements durables, un groupe de consommateurs par service, accusé de réception après traitement.
 * Un événement qui échoue plus de `maxDeliveries` fois part dans le flux des échecs (`<stream>.dead`) visible depuis la console.
 */
export class RedisStreamsEventBus extends EventBus {
  private readonly logger = new Logger('RedisEventBus');
  private readonly pub: Redis;
  private readonly readers: Redis[] = [];
  private running = true;
  private readonly stream: string;
  private readonly maxLen: number;
  private readonly maxDeliveries: number;
  private readonly blockMs: number;
  private readonly consumer = `c-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;

  constructor(private readonly opts: RedisBusOptions) {
    super();
    this.stream = opts.stream ?? 'elevage.events';
    this.maxLen = opts.maxLen ?? 100_000;
    this.maxDeliveries = opts.maxDeliveries ?? 3;
    this.blockMs = opts.blockMs ?? 2000;
    this.pub = new Redis(opts.url, { maxRetriesPerRequest: 3, lazyConnect: false });
  }

  async publish(event: DomainEvent): Promise<void> {
    await this.pub.xadd(this.stream, 'MAXLEN', '~', this.maxLen, '*', 'type', event.type, 'key', event.farmId ?? '', 'data', JSON.stringify(event));
  }

  async subscribe(sub: Subscription): Promise<void> {
    const group = sub.group;
    try { await this.pub.xgroup('CREATE', this.stream, group, '$', 'MKSTREAM'); }
    catch (e) { if (!String((e as Error).message).includes('BUSYGROUP')) throw e; }
    const reader = new Redis(this.opts.url, { maxRetriesPerRequest: null });
    this.readers.push(reader);
    void this.loop(reader, sub);
  }

  private async loop(reader: Redis, sub: Subscription): Promise<void> {
    const wanted = (type: string) => sub.types.includes('*') || sub.types.includes(type);
    while (this.running) {
      try {
        await this.reclaim(sub, wanted);
        const res = (await reader.xreadgroup('GROUP', sub.group, this.consumer, 'COUNT', 20, 'BLOCK', this.blockMs, 'STREAMS', this.stream, '>')) as [string, [string, string[]][]][] | null;
        if (!res) continue;
        for (const [, entries] of res) for (const [id, fields] of entries) await this.process(sub, id, fields, wanted);
      } catch (e) {
        if (!this.running) return;
        this.logger.warn(`Lecture interrompue : ${(e as Error).message}`);
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }

  private async process(sub: Subscription, id: string, fields: string[], wanted: (t: string) => boolean): Promise<void> {
    const map: Record<string, string> = {};
    for (let i = 0; i < fields.length; i += 2) map[fields[i]] = fields[i + 1];
    if (!wanted(map.type)) { await this.pub.xack(this.stream, sub.group, id); return; }
    try {
      await sub.handler(JSON.parse(map.data) as DomainEvent);
      await this.pub.xack(this.stream, sub.group, id);
    } catch (e) {
      this.logger.warn(`Échec du traitement de ${map.type} (${id}) : ${(e as Error).message}`);
    }
  }

  /** Reprend les messages restés sans accusé ; au-delà de `maxDeliveries` essais, les envoie en file morte. */
  private async reclaim(sub: Subscription, wanted: (t: string) => boolean): Promise<void> {
    const pending = (await this.pub.xpending(this.stream, sub.group, 'IDLE', 1000, '-', '+', 10)) as [string, string, number, number][];
    for (const [id, , , deliveries] of pending) {
      const claimed = (await this.pub.xclaim(this.stream, sub.group, this.consumer, 1000, id)) as [string, string[]][];
      for (const [cid, fields] of claimed) {
        if (deliveries >= this.maxDeliveries) {
          await this.pub.xadd(`${this.stream}.dead`, '*', 'group', sub.group, 'id', cid, 'fields', JSON.stringify(fields));
          await this.pub.xack(this.stream, sub.group, cid);
        } else await this.process(sub, cid, fields, wanted);
      }
    }
  }

  async close(): Promise<void> {
    this.running = false;
    this.readers.forEach((r) => r.disconnect());
    await this.pub.quit().catch(() => undefined);
  }
}
