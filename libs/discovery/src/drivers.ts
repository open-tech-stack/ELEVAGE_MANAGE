import { ServiceInstance, ServiceRegistry } from './service-registry';

/** Adresses fixées par variables d'environnement : SERVICES_AUTH_URL=http://auth:3001. Idéal en local et sur un petit VPS. */
export class StaticServiceRegistry extends ServiceRegistry {
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) { super(); }
  async register(): Promise<void> {}
  async heartbeat(): Promise<void> {}
  async deregister(): Promise<void> {}
  async instances(name: string): Promise<ServiceInstance[]> {
    const raw = this.env[`SERVICES_${name.toUpperCase().replace(/-/g, '_')}_URL`];
    if (!raw) return [];
    return raw.split(',').map((url, i) => ({ id: `${name}-static-${i}`, name, url: url.trim().replace(/\/$/, ''), healthy: true }));
  }
  async services(): Promise<string[]> {
    return Object.keys(this.env).filter((k) => /^SERVICES_.+_URL$/.test(k)).map((k) => k.slice(9, -4).toLowerCase().replace(/_/g, '-'));
  }
}

/** Registre en mémoire : tests et démonstration dans un seul processus. */
export class InMemoryServiceRegistry extends ServiceRegistry {
  private readonly store = new Map<string, ServiceInstance>();
  async register(i: ServiceInstance) { this.store.set(i.id, { ...i, healthy: true }); }
  async heartbeat(i: ServiceInstance) { if (!this.store.has(i.id)) await this.register(i); }
  async deregister(i: ServiceInstance) { this.store.delete(i.id); }
  async instances(name: string) { return [...this.store.values()].filter((i) => i.name === name && i.healthy !== false); }
  async services() { return [...new Set([...this.store.values()].map((i) => i.name))]; }
  markUnhealthy(id: string) { const i = this.store.get(id); if (i) i.healthy = false; }
}

/** Consul via son API HTTP : enregistrement avec contrôle TTL (le service doit confirmer qu'il est vivant). */
export class ConsulServiceRegistry extends ServiceRegistry {
  constructor(private readonly baseUrl: string, private readonly ttlSeconds = 15) { super(); }
  private async call(path: string, init?: RequestInit): Promise<Response> {
    const res = await fetch(`${this.baseUrl}${path}`, { ...init, signal: AbortSignal.timeout(3000) });
    if (!res.ok && res.status !== 404) throw new Error(`Consul ${path} : HTTP ${res.status}`);
    return res;
  }
  async register(i: ServiceInstance): Promise<void> {
    const u = new URL(i.url);
    await this.call('/v1/agent/service/register', {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ID: i.id, Name: i.name, Address: u.hostname, Port: Number(u.port || (u.protocol === 'https:' ? 443 : 80)), Meta: { ...i.meta, scheme: u.protocol.replace(':', '') },
        Check: { CheckID: `${i.id}:ttl`, TTL: `${this.ttlSeconds}s`, DeregisterCriticalServiceAfter: `${this.ttlSeconds * 4}s` } }),
    });
    await this.heartbeat(i);
  }
  async heartbeat(i: ServiceInstance): Promise<void> {
    const res = await this.call(`/v1/agent/check/pass/service:${i.id}`, { method: 'PUT' });
    if (res.status === 404) await this.call(`/v1/agent/check/pass/${i.id}:ttl`, { method: 'PUT' }).catch(() => undefined);
  }
  async deregister(i: ServiceInstance): Promise<void> { await this.call(`/v1/agent/service/deregister/${i.id}`, { method: 'PUT' }); }
  async instances(name: string): Promise<ServiceInstance[]> {
    const res = await this.call(`/v1/health/service/${encodeURIComponent(name)}?passing=true`);
    if (res.status === 404) return [];
    const rows = (await res.json()) as Array<{ Service: { ID: string; Service: string; Address: string; Port: number; Meta?: Record<string, string> } }>;
    return rows.map(({ Service: s }) => ({ id: s.ID, name: s.Service, url: `${s.Meta?.scheme ?? 'http'}://${s.Address}:${s.Port}`, meta: s.Meta, healthy: true }));
  }
  async services(): Promise<string[]> {
    const res = await this.call('/v1/catalog/services');
    return Object.keys((await res.json()) as Record<string, unknown>).filter((n) => n !== 'consul');
  }
}
