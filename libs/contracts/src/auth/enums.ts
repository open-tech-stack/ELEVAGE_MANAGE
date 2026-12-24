/** Rôle global dans la plateforme Open Numeric. NONE = utilisateur d'une ferme (le rôle de ferme est géré par le service farms). */
export const PlatformRole = {
  None: 'NONE',
  SuperAdmin: 'SUPER_ADMIN',
  Support: 'SUPPORT',
  Finance: 'FINANCE',
  Content: 'CONTENT',
} as const;
export type PlatformRole = (typeof PlatformRole)[keyof typeof PlatformRole];

export const UserStatus = { Active: 'ACTIVE', Blocked: 'BLOCKED' } as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];
