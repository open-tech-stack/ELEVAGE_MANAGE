import type { PlatformRole } from '@elevage/contracts';

export abstract class CodeHasher {
  abstract hash(code: string): Promise<string>;
  abstract verify(hash: string, code: string): Promise<boolean>;
}
export abstract class CodeGenerator { abstract generate(length: number): string }

export interface AccessToken { token: string; expiresInSeconds: number }
export abstract class AccessTokenIssuer {
  abstract issue(input: { userId: string; sessionId: string; platformRole: PlatformRole }): Promise<AccessToken>;
}

export interface RefreshToken { token: string; hash: string }
export abstract class RefreshTokenService {
  abstract generate(): RefreshToken;
  abstract hash(token: string): string;
}

/** Remise du code à l'utilisateur (SMS). Simulée tant que le service notifications n'est pas branché. */
export interface CodeDeliveryRequest { userId: string; name: string; phone: string; code: string; reason: 'account-created' | 'code-reset' | 'account-reactivated' }
export abstract class CodeDelivery { abstract deliver(req: CodeDeliveryRequest): Promise<void> }
