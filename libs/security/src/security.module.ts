import { DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { INTERNAL_KEY, InternalKeyGuard, JwtAuthGuard, PlatformRolesGuard } from './guards';
import { JwtTokenVerifier, TokenVerifier } from './token-verifier';

@Module({})
export class SecurityModule {
  /** Active la vérification des jetons et le contrôle des rôles plateforme sur toutes les routes du service. */
  static forRoot(opts: { publicKeyBase64: string; internalKey?: string }): DynamicModule {
    return {
      module: SecurityModule,
      imports: [JwtModule.register({})],
      providers: [
        { provide: TokenVerifier, inject: [JwtService], useFactory: (jwt: JwtService) => new JwtTokenVerifier(jwt, opts.publicKeyBase64) },
        { provide: INTERNAL_KEY, useValue: opts.internalKey },
        { provide: APP_GUARD, useClass: InternalKeyGuard },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: PlatformRolesGuard },
      ],
      exports: [TokenVerifier],
    };
  }
}
