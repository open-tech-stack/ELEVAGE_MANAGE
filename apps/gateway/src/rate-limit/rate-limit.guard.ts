import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { DomainError } from '@elevage/common';
import { ErrorCode } from '@elevage/contracts';
import { GATEWAY_CONFIG, GatewayConfig } from '../config/gateway.config';
import { RouteTable } from '../routing/route-table';
import { RateLimitStore } from './rate-limit.store';

/** Limitation de débit par adresse IP : limite générale + limites plus strictes sur certaines routes (connexion, inscription). */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly store: RateLimitStore, private readonly routes: RouteTable, @Inject(GATEWAY_CONFIG) private readonly config: GatewayConfig) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const ip = req.ip ?? 'unknown';
    const route = this.routes.match(req.method, req.path);
    const checks = [{ key: `g:${ip}`, limit: this.config.RATE_LIMIT_DEFAULT_PER_MINUTE, windowSeconds: 60 }];
    if (route?.rateLimit) checks.push({ key: `r:${route.rateLimit.key}:${ip}`, limit: route.rateLimit.limit, windowSeconds: route.rateLimit.windowSeconds });
    for (const c of checks) {
      const n = await this.store.hit(c.key, c.windowSeconds);
      if (n > c.limit) {
        res.setHeader('Retry-After', String(c.windowSeconds));
        throw new DomainError(ErrorCode.RateLimited, 'Trop de requêtes, réessayez dans un instant', 429, { retryAfterSeconds: c.windowSeconds });
      }
    }
    return true;
  }
}
