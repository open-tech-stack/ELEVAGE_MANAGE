import { DynamicModule, Global, Inject, Injectable, Logger, Module, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConsulServiceRegistry, InMemoryServiceRegistry, StaticServiceRegistry } from './drivers';
import { ServiceResolver } from './service-resolver';
import { ServiceInstance, ServiceRegistry } from './service-registry';

export interface DiscoveryOptions {
  driver: 'static' | 'memory' | 'consul';
  consulUrl?: string;
  /** Si défini, le service s'enregistre lui-même (les passerelles et clients n'ont pas besoin de s'enregistrer). */
  self?: { name: string; url: string; meta?: Record<string, string> };
  heartbeatMs?: number;
}
const OPTIONS = Symbol('DISCOVERY_OPTIONS');

/** S'enregistre au démarrage, confirme régulièrement qu'il est vivant, se retire à l'arrêt : un service arrêté disparaît du registre. */
@Injectable()
class SelfRegistration implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Discovery');
  private timer?: NodeJS.Timeout;
  private instance?: ServiceInstance;
  constructor(private readonly registry: ServiceRegistry, @Inject(OPTIONS) private readonly opts: DiscoveryOptions) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.opts.self) return;
    this.instance = { id: `${this.opts.self.name}-${randomUUID().slice(0, 8)}`, ...this.opts.self };
    try {
      await this.registry.register(this.instance);
      this.logger.log(`Enregistré : ${this.instance.name} (${this.instance.url})`);
    } catch (e) { this.logger.warn(`Enregistrement impossible : ${(e as Error).message}`); }
    this.timer = setInterval(() => { this.registry.heartbeat(this.instance!).catch((e) => this.logger.warn(`Battement perdu : ${e.message}`)); }, this.opts.heartbeatMs ?? 5000);
    this.timer.unref();
  }
  async onApplicationShutdown(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    if (this.instance) await this.registry.deregister(this.instance).catch(() => undefined);
  }
}

@Global()
@Module({})
export class DiscoveryModule {
  static forRoot(opts: DiscoveryOptions): DynamicModule {
    return {
      module: DiscoveryModule,
      providers: [
        { provide: OPTIONS, useValue: opts },
        { provide: ServiceRegistry, useFactory: () => opts.driver === 'consul' ? new ConsulServiceRegistry(opts.consulUrl ?? 'http://localhost:8500') : opts.driver === 'memory' ? new InMemoryServiceRegistry() : new StaticServiceRegistry() },
        { provide: ServiceResolver, inject: [ServiceRegistry], useFactory: (r: ServiceRegistry) => new ServiceResolver(r) },
        SelfRegistration,
      ],
      exports: [ServiceRegistry, ServiceResolver],
    };
  }
}
