import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ErrorCode, PlatformRole, Principal } from '@elevage/contracts';
import { ForbiddenError, RequestContextStore, UnauthorizedError } from '@elevage/common';
import { IS_INTERNAL, IS_PUBLIC, PLATFORM_ROLES } from './decorators';
import { TokenVerifier } from './token-verifier';

export const INTERNAL_KEY = Symbol('INTERNAL_KEY');

/** Refus par défaut : toute route exige un jeton valide sauf si elle est marquée @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly verifier: TokenVerifier) {}
  canActivate(ctx: ExecutionContext): boolean {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest<Request & { principal?: Principal }>();
    const header = req.header('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) throw new UnauthorizedError('Jeton manquant');
    req.principal = this.verifier.verify(token);
    RequestContextStore.setUser(req.principal.userId);
    return true;
  }
}

@Injectable()
export class PlatformRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<PlatformRole[] | undefined>(PLATFORM_ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (!roles) return true;
    const principal = ctx.switchToHttp().getRequest<{ principal?: Principal }>().principal;
    const role = principal?.platformRole;
    if (role === 'SUPER_ADMIN' || (role && roles.includes(role))) return true;
    throw new ForbiddenError('Réservé à Open Numeric', ErrorCode.Forbidden);
  }
}

/** Service à service : en-tête x-internal-key comparé à temps constant. Actif seulement sur les routes @InternalOnly(). */
@Injectable()
export class InternalKeyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, @Inject(INTERNAL_KEY) private readonly key: string | undefined) {}
  canActivate(ctx: ExecutionContext): boolean {
    if (!this.reflector.getAllAndOverride<boolean>(IS_INTERNAL, [ctx.getHandler(), ctx.getClass()])) return true;
    const given = ctx.switchToHttp().getRequest<Request>().header('x-internal-key') ?? '';
    const a = Buffer.from(given), b = Buffer.from(this.key ?? '');
    if (!this.key || a.length !== b.length || !timingSafeEqual(a, b)) throw new ForbiddenError('Appel interne refusé');
    return true;
  }
}
