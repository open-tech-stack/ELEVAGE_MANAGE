import type { PlatformRole } from './enums';

/** Contenu du jeton d'accès. Les rôles de ferme n'y figurent pas : ils changent trop souvent. */
export interface AccessTokenPayload {
  /** Identifiant de l'utilisateur. */
  sub: string;
  /** Identifiant de session (révocation). */
  sid: string;
  /** Rôle plateforme. */
  plat: PlatformRole;
  iat?: number;
  exp?: number;
}

/** Identité vérifiée, disponible dans chaque service via @CurrentPrincipal(). */
export interface Principal {
  userId: string;
  sessionId: string;
  platformRole: PlatformRole;
}
