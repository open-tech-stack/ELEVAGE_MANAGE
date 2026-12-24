import { Inject, Injectable } from '@nestjs/common';
import { ServiceUnavailableError } from '@elevage/common';
import { ServiceResolver } from '@elevage/discovery';
import { FARMS_CONFIG, FarmsConfig } from '../../config/farms.config';

export interface PeerResponse<T> { status: number; body: T }

/** Appel HTTP vers un autre service : adresse trouvée par la découverte, clé de service, délai maximal. */
@Injectable()
export class PeerHttpClient {
  constructor(private readonly resolver: ServiceResolver, @Inject(FARMS_CONFIG) private readonly config: FarmsConfig) {}

  async call<T>(service: string, method: 'GET' | 'POST', path: string, body?: unknown): Promise<PeerResponse<T>> {
    const instance = await this.resolver.resolve(service);
    try {
      const res = await fetch(`${instance.url.replace(/\/$/, '')}/api/v1${path}`, {
        method, signal: AbortSignal.timeout(this.config.PEER_TIMEOUT_MS),
        headers: { 'content-type': 'application/json', 'x-internal-key': this.config.INTERNAL_API_KEY },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
    } catch (e) {
      this.resolver.invalidate(service);
      throw new ServiceUnavailableError(`Le service « ${service} » ne répond pas`, { service, reason: (e as Error).name });
    }
  }
}
