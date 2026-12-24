import { Injectable } from '@nestjs/common';
import { createPublicKey, KeyObject } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { AccessTokenPayload, ErrorCode, Principal } from '@elevage/contracts';
import { UnauthorizedError } from '@elevage/common';

export abstract class TokenVerifier { abstract verify(token: string): Principal; }

export const decodeKey = (b64: string): string => Buffer.from(b64, 'base64').toString('utf8');

/** Vérifie les jetons RS256 émis par le service auth : les autres services n'ont que la clé publique. */
@Injectable()
export class JwtTokenVerifier extends TokenVerifier {
  private readonly key: KeyObject;
  constructor(private readonly jwt: JwtService, publicKeyBase64: string) {
    super();
    this.key = createPublicKey(decodeKey(publicKeyBase64));
  }
  verify(token: string): Principal {
    try {
      const p = this.jwt.verify<AccessTokenPayload>(token, { publicKey: this.key.export({ type: 'spki', format: 'pem' }) as string, algorithms: ['RS256'] });
      return { userId: p.sub, sessionId: p.sid, platformRole: p.plat };
    } catch {
      throw new UnauthorizedError('Jeton invalide ou expiré', ErrorCode.Unauthorized);
    }
  }
}
