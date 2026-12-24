import { Injectable } from '@nestjs/common';
import { ServiceUnavailableError } from '@elevage/common';
import { ServiceInstance, ServiceRegistry } from './service-registry';

/** Choisit une instance (tourniquet) avec un cache court pour ne pas interroger le registre à chaque requête. */
@Injectable()
export class ServiceResolver {
  private readonly cache = new Map<string, { at: number; list: ServiceInstance[] }>();
  private readonly cursor = new Map<string, number>();
  constructor(private readonly registry: ServiceRegistry, private readonly ttlMs = 5000) {}

  async resolve(name: string, exclude: string[] = []): Promise<ServiceInstance> {
    const list = (await this.list(name)).filter((i) => !exclude.includes(i.id));
    if (list.length === 0) throw new ServiceUnavailableError(`Le service « ${name} » est indisponible`, { service: name });
    const n = (this.cursor.get(name) ?? 0) % list.length;
    this.cursor.set(name, n + 1);
    return list[n];
  }
  async list(name: string): Promise<ServiceInstance[]> {
    const hit = this.cache.get(name);
    if (hit && Date.now() - hit.at < this.ttlMs) return hit.list;
    const list = await this.registry.instances(name);
    this.cache.set(name, { at: Date.now(), list });
    return list;
  }
  invalidate(name: string): void { this.cache.delete(name); }
}
