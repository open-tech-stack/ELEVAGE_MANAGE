import { Inject, Injectable } from '@nestjs/common';
import { ServiceUnavailableError } from '@elevage/common';
import { ServiceResolver } from './service-resolver';

export const PEER_OPTIONS = Symbol('PEER_OPTIONS');
export interface PeerOptions { internalKey: string; timeoutMs: number }
export interface PeerResponse<T> { status: number; body: T }

/** Appel HTTP d'un service vers un autre : adresse trouvée par la découverte, clé de service, délai maximal, jeton de l'utilisateur transmis si besoin. */
@Injectable()
export class PeerHttpClient {
  constructor(private readonly resolver: ServiceResolver, @Inject(PEER_OPTIONS) private readonly options: PeerOptions) {}

  async call<T>(service: string, method: 'GET' | 'POST', path: string, opts: { body?: unknown; bearer?: string } = {}): Promise<PeerResponse<T>> {
    const instance = await this.resolver.resolve(service);
    try {
      const res = await fetch(`${instance.url.replace(/\/$/, '')}/api/v1${path}`, {
        method, signal: AbortSignal.timeout(this.options.timeoutMs),
        headers: { 'content-type': 'application/json', 'x-internal-key': this.options.internalKey, ...(opts.bearer && { authorization: `Bearer ${opts.bearer}` }) },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      });
      const text = await res.text();
      return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
    } catch (e) {
      this.resolver.invalidate(service);
      throw new ServiceUnavailableError(`Le service « ${service} » ne répond pas`, { service, reason: (e as Error).name });
    }
  }
}
