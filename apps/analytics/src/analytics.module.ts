import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule as LivenessModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { MessagingModule } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { ANALYTICS_CONFIG, AnalyticsConfig } from './config/analytics.config';
import { AuditUseCase, FarmActivityUseCase, FarmAuditUseCase, PlatformDailyUseCase, PlatformOverviewUseCase } from './application/use-cases/analytics.use-cases';
import { ActivityRepository, FarmPort } from './domain/ports/ports';
import { HttpFarmClient } from './infrastructure/clients/http-farm.client';
import { EventsConsumer } from './infrastructure/consumers/events.consumer';
import { PrismaActivityRepository } from './infrastructure/persistence/prisma-activity.repository';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { AnalyticsController } from './presentation/controllers/analytics.controller';

@Module({})
export class AnalyticsAppModule implements NestModule {
  static register(config: AnalyticsConfig): DynamicModule {
    return {
      module: AnalyticsAppModule,
      imports: [
        LoggingModule.forRoot('analytics', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'analytics', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        LivenessModule.forRoot(),
      ],
      controllers: [AnalyticsController],
      providers: [
        { provide: ANALYTICS_CONFIG, useValue: config },
        PrismaService,
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: ActivityRepository, useClass: PrismaActivityRepository },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: FarmPort, useClass: HttpFarmClient },
        EventsConsumer, PlatformOverviewUseCase, PlatformDailyUseCase, AuditUseCase, FarmActivityUseCase, FarmAuditUseCase,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
