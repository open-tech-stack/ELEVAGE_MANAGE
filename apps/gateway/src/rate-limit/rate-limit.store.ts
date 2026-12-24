import Redis from 'ioredis';

export abstract class RateLimitStore {
  /** Compte une requête dans la fenêtre et renvoie le total. */
  abstract hit(key: string, windowSeconds: number): Promise<number>;
  async close(): Promise<void> {}
}

export class MemoryRateLimitStore extends RateLimitStore {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();
  async hit(key: string, windowSeconds: number): Promise<number> {
    const now = Date.now();
    if (this.buckets.size > 10_000) for (const [k, b] of this.buckets) if (b.resetAt <= now) this.buckets.delete(k);
    const b = this.buckets.get(key);
    if (!b || b.resetAt <= now) { this.buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 }); return 1; }
    return ++b.count;
  }
}

/** Partagé entre plusieurs instances de la passerelle. */
export class RedisRateLimitStore extends RateLimitStore {
  private readonly redis: Redis;
  constructor(url: string) { super(); this.redis = new Redis(url, { maxRetriesPerRequest: 2 }); }
  async hit(key: string, windowSeconds: number): Promise<number> {
    const k = `rl:${key}`;
    const n = await this.redis.incr(k);
    if (n === 1) await this.redis.expire(k, windowSeconds);
    return n;
  }
  override async close(): Promise<void> { await this.redis.quit().catch(() => undefined); }
}
