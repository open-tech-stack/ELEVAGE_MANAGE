import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { Clock, CorrelationMiddleware, HealthModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule } from '@elevage/discovery';
import { MessagingModule, OutboxStore, outboxProviders } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { AUTH_CONFIG, AuthConfig } from './config/auth.config';
import { LOGIN_POLICY, LoginPolicy } from './domain/login-policy';
import { PHONE_RULES } from './application/phone-rules';
import { UserViewMapper } from './application/mappers/user-view.mapper';
import { PlatformBootstrapService } from './application/services/platform-bootstrap.service';
import { SessionIssuer } from './application/services/session-issuer.service';
import { ChangeCodeUseCase } from './application/use-cases/change-code.use-case';
import { CreateOwnerUseCase } from './application/use-cases/create-owner.use-case';
import { GetUserUseCase } from './application/use-cases/get-user.use-case';
import { ListUsersUseCase } from './application/use-cases/list-users.use-case';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import { BlockUserUseCase, FlagUserUseCase, ResetCodeUseCase, UnblockUserUseCase } from './application/use-cases/moderate-user.use-cases';
import { RefreshSessionUseCase } from './application/use-cases/refresh-session.use-case';
import { GetAccountContactUseCase, ProvisionAccountUseCase, ResetMemberCodeUseCase } from './application/use-cases/provision-account.use-case';
import { RegisterOwnerUseCase } from './application/use-cases/register-owner.use-case';
import { LoginEventRepository } from './domain/ports/login-event.repository';
import { AccessTokenIssuer, CodeDelivery, CodeGenerator, CodeHasher, RefreshTokenService } from './domain/ports/security.ports';
import { SessionRepository } from './domain/ports/session.repository';
import { UserRepository } from './domain/ports/user.repository';
import { SimulatedCodeDelivery } from './infrastructure/delivery/simulated-code-delivery';
import { PrismaLoginEventRepository } from './infrastructure/persistence/prisma-login-event.repository';
import { PrismaOutboxStore } from './infrastructure/persistence/prisma-outbox.store';
import { PrismaSessionRepository } from './infrastructure/persistence/prisma-session.repository';
import { PrismaUserRepository } from './infrastructure/persistence/prisma-user.repository';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { Argon2CodeHasher } from './infrastructure/security/argon2-code-hasher';
import { CryptoCodeGenerator } from './infrastructure/security/crypto-code-generator';
import { JwtAccessTokenIssuer } from './infrastructure/security/jwt-access-token.issuer';
import { OpaqueRefreshTokenService } from './infrastructure/security/refresh-token.service';
import { UuidV7Generator } from './infrastructure/security/uuid-v7.generator';
import { AuthController } from './presentation/controllers/auth.controller';
import { InternalAccountsController } from './presentation/controllers/internal-accounts.controller';
import { UsersAdminController } from './presentation/controllers/users-admin.controller';

const USE_CASES = [RegisterOwnerUseCase, LoginUseCase, RefreshSessionUseCase, LogoutUseCase, GetUserUseCase, ListUsersUseCase, ChangeCodeUseCase, CreateOwnerUseCase, BlockUserUseCase, UnblockUserUseCase, FlagUserUseCase, ResetCodeUseCase, ProvisionAccountUseCase, GetAccountContactUseCase, ResetMemberCodeUseCase];

@Module({})
export class AuthModule implements NestModule {
  static register(config: AuthConfig): DynamicModule {
    const policy: LoginPolicy = { maxAttempts: config.LOGIN_MAX_ATTEMPTS, lockMinutes: config.LOGIN_LOCK_MINUTES, codeLength: config.CODE_LENGTH, accessTtlSeconds: config.ACCESS_TTL_SECONDS, refreshTtlDays: config.REFRESH_TTL_DAYS };
    return {
      module: AuthModule,
      imports: [
        LoggingModule.forRoot('auth', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY, internalKey: config.INTERNAL_API_KEY }),
        JwtModule.register({}),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'auth', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        HealthModule.forRoot(),
      ],
      controllers: [AuthController, UsersAdminController, InternalAccountsController],
      providers: [
        { provide: AUTH_CONFIG, useValue: config },
        { provide: LOGIN_POLICY, useValue: policy },
        { provide: PHONE_RULES, useValue: { defaultCountryCode: config.DEFAULT_COUNTRY_CODE, nationalLength: config.PHONE_NATIONAL_LENGTH } },
        PrismaService,
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: UserRepository, useClass: PrismaUserRepository },
        { provide: SessionRepository, useClass: PrismaSessionRepository },
        { provide: LoginEventRepository, useClass: PrismaLoginEventRepository },
        { provide: CodeHasher, useClass: Argon2CodeHasher },
        { provide: CodeGenerator, useClass: CryptoCodeGenerator },
        { provide: AccessTokenIssuer, useClass: JwtAccessTokenIssuer },
        { provide: RefreshTokenService, useClass: OpaqueRefreshTokenService },
        { provide: CodeDelivery, useClass: SimulatedCodeDelivery },
        { provide: OutboxStore, useClass: PrismaOutboxStore },
        ...outboxProviders({ intervalMs: config.OUTBOX_INTERVAL_MS }),
        UserViewMapper, SessionIssuer, PlatformBootstrapService,
        ...USE_CASES,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
