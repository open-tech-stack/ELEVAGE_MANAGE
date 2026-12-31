import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule as LivenessModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { MessagingModule, OutboxStore, outboxProviders } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { CONTENT_CONFIG, ContentConfig } from './config/content.config';
import { GuideMapper } from './application/mappers';
import { CreateGuideUseCase, DeleteGuideUseCase, GetGuideUseCase, GuideLoader, ListGuidesUseCase, RecommendGuidesUseCase, SetPublishedUseCase, UpdateGuideUseCase, VerifyGuideUseCase } from './application/use-cases/guide.use-cases';
import { FarmProfilePort, GuideRepository } from './domain/ports/ports';
import { HttpFarmProfileClient } from './infrastructure/clients/http-farm-profile.client';
import { OutboxWriter } from './infrastructure/persistence/outbox-writer';
import { PrismaGuideRepository } from './infrastructure/persistence/prisma-guide.repository';
import { PrismaOutboxStore } from './infrastructure/persistence/prisma-outbox.store';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { PartnersController } from './presentation/controllers/partners.controller';
import { PrismaPartnerRepository } from './infrastructure/persistence/prisma-partner.repository';
import { PartnerRepository, ProgressRepository } from './domain/ports/ports';
import { ContactPartnerUseCase, CreatePartnerUseCase, DeletePartnerUseCase, ListPartnersUseCase, UpdatePartnerUseCase } from './application/use-cases/partner.use-cases';
import { PrismaProgressRepository } from './infrastructure/persistence/prisma-progress.repository';
import { ListMyProgressUseCase, RecordProgressUseCase } from './application/use-cases/progress.use-cases';
import { ContentController } from './presentation/controllers/content.controller';

const USE_CASES = [CreateGuideUseCase, GetGuideUseCase, ListGuidesUseCase, UpdateGuideUseCase, SetPublishedUseCase, VerifyGuideUseCase, DeleteGuideUseCase, RecommendGuidesUseCase, GuideLoader, ListPartnersUseCase, CreatePartnerUseCase, UpdatePartnerUseCase, DeletePartnerUseCase, ContactPartnerUseCase, ListMyProgressUseCase, RecordProgressUseCase];

@Module({})
export class ContentAppModule implements NestModule {
  static register(config: ContentConfig): DynamicModule {
    return {
      module: ContentAppModule,
      imports: [
        LoggingModule.forRoot('content', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'content', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        LivenessModule.forRoot(),
      ],
      controllers: [ContentController, PartnersController],
      providers: [
        { provide: CONTENT_CONFIG, useValue: config },
        PrismaService,
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: GuideRepository, useClass: PrismaGuideRepository },
        { provide: PartnerRepository, useClass: PrismaPartnerRepository },
        { provide: ProgressRepository, useClass: PrismaProgressRepository },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: FarmProfilePort, useClass: HttpFarmProfileClient },
        { provide: OutboxStore, useClass: PrismaOutboxStore },
        ...outboxProviders({ intervalMs: config.OUTBOX_INTERVAL_MS }),
        OutboxWriter, GuideMapper,
        ...USE_CASES,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
