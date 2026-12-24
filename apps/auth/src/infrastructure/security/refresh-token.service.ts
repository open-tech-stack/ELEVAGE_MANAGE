import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { RefreshToken, RefreshTokenService } from '../../domain/ports/security.ports';

@Injectable()
export class OpaqueRefreshTokenService extends RefreshTokenService {
  generate(): RefreshToken { const token = randomBytes(48).toString('base64url'); return { token, hash: this.hash(token) }; }
  hash(token: string): string { return createHash('sha256').update(token).digest('hex'); }
}
