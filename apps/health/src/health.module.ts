import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule as LivenessModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { MessagingModule, OutboxStore, outboxProviders } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { HEALTH_CONFIG, HealthConfig } from './config/health.config';
import { HealthMapper } from './application/mappers';
import { HealthAccess } from './application/services/health-access.service';
import { DeleteCareUseCase, GetCareUseCase, ListCareUseCase, RecordCareUseCase } from './application/use-cases/care.use-cases';
import { AddIncidentCommentUseCase, ListIncidentCommentsUseCase, SetChecklistUseCase, StartIncidentUseCase, DeleteIncidentUseCase, GetIncidentUseCase, IncidentLoader, ListIncidentsUseCase, ReportIncidentUseCase, ResolveIncidentUseCase, UpdateIncidentUseCase } from './application/use-cases/incident.use-cases';
import { DeleteMortalityUseCase, ListMortalitiesUseCase, RecordMortalityUseCase } from './application/use-cases/mortality.use-cases';
import { GetHealthSummaryUseCase, ListFollowUpsUseCase, ListWithdrawalsUseCase } from './application/use-cases/summary.use-cases';
import { CareRepository, EntitlementsPort, FarmPort, IncidentCommentRepository, IncidentRepository, MortalityRepository } from './domain/ports/ports';
import { HttpEntitlementsClient, HttpFarmClient } from './infrastructure/clients/http-farm.client';
import { FarmEventsConsumer } from './infrastructure/consumers/farm-events.consumer';
import { OutboxWriter } from './infrastructure/persistence/outbox-writer';
import { PrismaCareRepository } from './infrastructure/persistence/prisma-care.repository';
import { PrismaIncidentCommentRepository } from './infrastructure/persistence/prisma-incident-comment.repository';
import { PrismaIncidentRepository } from './infrastructure/persistence/prisma-incident.repository';
import { PrismaMortalityRepository } from './infrastructure/persistence/prisma-mortality.repository';
import { PrismaOutboxStore } from './infrastructure/persistence/prisma-outbox.store';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { HealthPlatformController } from './presentation/controllers/platform.controller';
import { PrismaPlatformStatsReader } from './infrastructure/persistence/prisma-platform-stats';
import { PlatformStatsReader } from './domain/ports/platform-stats';
import { HealthController } from './presentation/controllers/health.controller';

const USE_CASES = [
  ReportIncidentUseCase, StartIncidentUseCase, SetChecklistUseCase, AddIncidentCommentUseCase, ListIncidentCommentsUseCase, GetIncidentUseCase, ListIncidentsUseCase, UpdateIncidentUseCase, ResolveIncidentUseCase, DeleteIncidentUseCase, IncidentLoader,
  RecordMortalityUseCase, ListMortalitiesUseCase, DeleteMortalityUseCase, RecordCareUseCase, ListCareUseCase, GetCareUseCase, DeleteCareUseCase,
  ListWithdrawalsUseCase, ListFollowUpsUseCase, GetHealthSummaryUseCase,
];

@Module({})
export class HealthAppModule implements NestModule {
  static register(config: HealthConfig): DynamicModule {
    return {
      module: HealthAppModule,
      imports: [
        LoggingModule.forRoot('health', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'health', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        LivenessModule.forRoot(),
      ],
      controllers: [HealthController, HealthPlatformController],
      providers: [
        { provide: HEALTH_CONFIG, useValue: config },
        PrismaService,
        { provide: PlatformStatsReader, useClass: PrismaPlatformStatsReader },
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: IncidentRepository, useClass: PrismaIncidentRepository },
        { provide: IncidentCommentRepository, useClass: PrismaIncidentCommentRepository },
        { provide: MortalityRepository, useClass: PrismaMortalityRepository },
        { provide: CareRepository, useClass: PrismaCareRepository },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: FarmPort, useClass: HttpFarmClient },
        { provide: EntitlementsPort, useClass: HttpEntitlementsClient },
        { provide: OutboxStore, useClass: PrismaOutboxStore },
        ...outboxProviders({ intervalMs: config.OUTBOX_INTERVAL_MS }),
        OutboxWriter, HealthMapper, HealthAccess, FarmEventsConsumer,
        ...USE_CASES,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
