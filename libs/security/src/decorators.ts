import { applyDecorators, createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { PlatformRole, Principal } from '@elevage/contracts';

export const IS_PUBLIC = 'isPublic';
export const PLATFORM_ROLES = 'platformRoles';

/** Route accessible sans jeton. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Route réservée à ces rôles plateforme (SUPER_ADMIN passe toujours). */
export const PlatformRoles = (...roles: PlatformRole[]) => SetMetadata(PLATFORM_ROLES, roles);

export const CurrentPrincipal = createParamDecorator((_: unknown, ctx: ExecutionContext): Principal => {
  return ctx.switchToHttp().getRequest<{ principal: Principal }>().principal;
});

export const IS_INTERNAL = 'isInternal';
/** Route réservée aux autres services (clé de service, jamais exposée par la passerelle). Sans jeton utilisateur. */
export const InternalOnly = () => applyDecorators(SetMetadata(IS_PUBLIC, true), SetMetadata(IS_INTERNAL, true));
