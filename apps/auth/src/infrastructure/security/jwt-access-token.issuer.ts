import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createPrivateKey } from 'node:crypto';
import { AccessTokenPayload } from '@elevage/contracts';
import { decodeKey } from '@elevage/security';
import { AUTH_CONFIG, AuthConfig } from '../../config/auth.config';
import { AccessToken, AccessTokenIssuer } from '../../domain/ports/security.ports';

@Injectable()
export class JwtAccessTokenIssuer extends AccessTokenIssuer {
  private readonly privateKey: string;
  constructor(private readonly jwt: JwtService, @Inject(AUTH_CONFIG) private readonly config: AuthConfig) {
    super();
    this.privateKey = createPrivateKey(decodeKey(config.JWT_PRIVATE_KEY)).export({ type: 'pkcs8', format: 'pem' }) as string;
  }
  async issue(input: { userId: string; sessionId: string; platformRole: AccessTokenPayload['plat'] }): Promise<AccessToken> {
    const payload: AccessTokenPayload = { sub: input.userId, sid: input.sessionId, plat: input.platformRole };
    const token = await this.jwt.signAsync(payload, { privateKey: this.privateKey, algorithm: 'RS256', expiresIn: this.config.ACCESS_TTL_SECONDS, issuer: this.config.JWT_ISSUER });
    return { token, expiresInSeconds: this.config.ACCESS_TTL_SECONDS };
  }
}
