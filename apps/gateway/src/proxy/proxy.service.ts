import { Inject, Injectable, Logger } from '@nestjs/common';
import { Readable } from 'node:stream';
import type { Request, Response } from 'express';
import { NotFoundError, ServiceUnavailableError, UnauthorizedError, CORRELATION_HEADER, RequestContextStore } from '@elevage/common';
import { ServiceInstance, ServiceResolver } from '@elevage/discovery';
import { TokenVerifier } from '@elevage/security';
import { GATEWAY_CONFIG, GatewayConfig } from '../config/gateway.config';
import { RouteTable } from '../routing/route-table';
import { CircuitBreaker } from './circuit-breaker';

const FORWARDED_REQUEST_HEADERS = ['authorization', 'content-length', 'content-type', 'accept', 'accept-language', 'user-agent'];
const FORWARDED_RESPONSE_HEADERS = ['x-content-type-options', 'content-security-policy', 'content-type', 'retry-after', 'cache-control', 'etag', 'content-disposition', 'location'];
const IDEMPOTENT = new Set(['GET', 'HEAD']);

/** Vérifie le jeton, choisit une instance du service cible, relaie la requête et renvoie la réponse telle quelle. */
@Injectable()
export class ProxyService {
  private readonly logger = new Logger('Proxy');
  private readonly breaker = new CircuitBreaker();

  constructor(private readonly routes: RouteTable, private readonly resolver: ServiceResolver, private readonly verifier: TokenVerifier, @Inject(GATEWAY_CONFIG) private readonly config: GatewayConfig) {}

  async handle(req: Request, res: Response): Promise<void> {
    const route = this.routes.match(req.method, req.path);
    if (!route) throw new NotFoundError('Route inconnue');
    // Refus dès la passerelle des appels sans jeton valide (les services revérifient : confiance zéro).
    if (!route.isPublic) {
      const [scheme, token] = (req.header('authorization') ?? '').split(' ');
      if (scheme?.toLowerCase() !== 'bearer' || !token) throw new UnauthorizedError('Jeton manquant');
      RequestContextStore.setUser(this.verifier.verify(token).userId);
    }
    const service = route.rule.service;
    const upstream = await this.send(service, req);
    res.status(upstream.status);
    for (const h of FORWARDED_RESPONSE_HEADERS) { const v = upstream.headers.get(h); if (v) res.setHeader(h, v); }
    res.send(Buffer.from(await upstream.arrayBuffer()));
  }

  private async send(service: string, req: Request): Promise<Response_> {
    const tried: string[] = [];
    const attempts = IDEMPOTENT.has(req.method) ? 2 : 1;
    let lastError: unknown;
    for (let i = 0; i < attempts; i++) {
      const instance = await this.pick(service, tried);
      tried.push(instance.id);
      try {
        const r = await this.call(instance, req);
        if (r.status === 502 || r.status === 503 || r.status === 504) { this.breaker.failure(instance.id); lastError = new Error(`HTTP ${r.status}`); continue; }
        this.breaker.success(instance.id);
        return r;
      } catch (e) {
        lastError = e;
        this.breaker.failure(instance.id);
        this.resolver.invalidate(service);
        this.logger.warn(`${service} (${instance.url}) injoignable : ${(e as Error).message}`);
      }
    }
    throw new ServiceUnavailableError(`Le service « ${service} » est indisponible`, { service, reason: (lastError as Error)?.message });
  }

  private pick(service: string, tried: string[]): Promise<ServiceInstance> {
    return this.resolver.resolve(service, [...this.breaker.openIds(), ...tried]);
  }

  private call(instance: ServiceInstance, req: Request): Promise<Response_> {
    const headers = new Headers();
    for (const h of FORWARDED_REQUEST_HEADERS) { const v = req.header(h); if (v) headers.set(h, v); }
    headers.set(CORRELATION_HEADER, RequestContextStore.correlationId() ?? '');
    headers.set('x-forwarded-for', [req.header('x-forwarded-for'), req.ip].filter(Boolean).join(', '));
    headers.set('x-forwarded-host', req.header('host') ?? '');
    const url = `${instance.url}${req.originalUrl}`;
    // Envoi de fichier : le flux est relayé tel quel (le corps n'a pas été lu par l'analyseur JSON), sans être gardé en mémoire.
    if ((req.header('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) {
      return fetch(url, { method: req.method, headers, body: Readable.toWeb(req) as never, duplex: 'half', signal: AbortSignal.timeout(this.config.UPSTREAM_TIMEOUT_MS * 6), redirect: 'manual' } as RequestInit);
    }
    headers.delete('content-length');
    const hasBody = !IDEMPOTENT.has(req.method) && req.body !== undefined && Object.keys(req.body ?? {}).length > 0;
    if (hasBody) headers.set('content-type', 'application/json');
    return fetch(url, { method: req.method, headers, body: hasBody ? JSON.stringify(req.body) : undefined, signal: AbortSignal.timeout(this.config.UPSTREAM_TIMEOUT_MS), redirect: 'manual' });
  }
}

type Response_ = globalThis.Response;
