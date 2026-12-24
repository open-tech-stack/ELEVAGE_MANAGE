import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import type { DomainEvent } from '@elevage/contracts';
import { EventBus } from './event-bus';

export interface OutboxRecord { id: string; event: DomainEvent; attempts: number }

/**
 * Port du magasin d'outbox : chaque service l'implémente dans SA base.
 * L'événement est écrit dans la même transaction que la donnée ; le relais le publie ensuite.
 */
export abstract class OutboxStore {
  /** Réserve un lot d'événements à publier (sans conflit entre plusieurs instances). */
  abstract claimBatch(limit: number, lockSeconds: number): Promise<OutboxRecord[]>;
  abstract markPublished(ids: string[]): Promise<void>;
  abstract markFailed(id: string, error: string): Promise<void>;
}
export const OUTBOX_OPTIONS = Symbol('OUTBOX_OPTIONS');
export interface OutboxOptions { intervalMs: number; batchSize: number; lockSeconds: number }

@Injectable()
export class OutboxRelay implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('OutboxRelay');
  private timer?: NodeJS.Timeout;
  private busy = false;
  constructor(private readonly store: OutboxStore, private readonly bus: EventBus, @Inject(OUTBOX_OPTIONS) private readonly opts: OutboxOptions) {}

  onApplicationBootstrap(): void {
    if (this.opts.intervalMs <= 0) return;
    this.timer = setInterval(() => void this.flush(), this.opts.intervalMs);
    this.timer.unref();
  }
  async onApplicationShutdown(): Promise<void> { if (this.timer) clearInterval(this.timer); await this.flush(); }

  /** Publie les événements en attente. Public pour les tests. */
  async flush(): Promise<number> {
    if (this.busy) return 0;
    this.busy = true;
    let sent = 0;
    try {
      const batch = await this.store.claimBatch(this.opts.batchSize, this.opts.lockSeconds);
      const done: string[] = [];
      for (const rec of batch) {
        try { await this.bus.publish(rec.event); done.push(rec.id); sent++; }
        catch (e) { this.logger.warn(`Publication impossible (${rec.event.type}) : ${(e as Error).message}`); await this.store.markFailed(rec.id, (e as Error).message); }
      }
      if (done.length) await this.store.markPublished(done);
    } catch (e) { this.logger.warn(`Relais : ${(e as Error).message}`); }
    finally { this.busy = false; }
    return sent;
  }
}
