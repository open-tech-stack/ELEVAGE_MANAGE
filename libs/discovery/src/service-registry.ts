export interface ServiceInstance {
  id: string;
  name: string;
  url: string;
  /** Métadonnées libres : version, région, étiquettes. */
  meta?: Record<string, string>;
  healthy?: boolean;
}

/** Port de découverte : l'implémentation (statique, mémoire, Consul) se choisit par configuration. */
export abstract class ServiceRegistry {
  abstract register(instance: ServiceInstance): Promise<void>;
  abstract heartbeat(instance: ServiceInstance): Promise<void>;
  abstract deregister(instance: ServiceInstance): Promise<void>;
  /** Instances en bonne santé d'un service. */
  abstract instances(name: string): Promise<ServiceInstance[]>;
  abstract services(): Promise<string[]>;
}
