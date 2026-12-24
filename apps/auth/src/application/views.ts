import type { PlatformRole, UserStatus } from '@elevage/contracts';

/** Vue d'un compte : jamais de code, jamais d'empreinte. */
export interface UserView {
  id: string;
  name: string;
  phone: string;
  platformRole: PlatformRole;
  status: UserStatus;
  blockedReason: string | null;
  blockedAt: string | null;
  suspicious: boolean;
  locked: boolean;
  mustChangeCode: boolean;
  lastLoginAt: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface AuthResult {
  tokenType: 'Bearer';
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  user: UserView;
}

/** Résultat d'une création ou réinitialisation : le code n'est affiché qu'une fois. */
export interface IssuedCodeResult { user: UserView; code: string }

export interface ClientInfo { ip: string | null; userAgent: string | null }
