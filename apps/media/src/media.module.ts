import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { MessagingModule, OutboxStore, outboxProviders } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { MEDIA_CONFIG, MediaConfig } from './config/media.config';
import { MediaAccess } from './application/services/media-access.service';
import { DeleteMediaUseCase, DownloadMediaUseCase, GetMediaUseCase, ListMediaUseCase, UploadMediaUseCase } from './application/use-cases/media.use-cases';
import { EntitlementsPort, FarmPort, MediaRepository, StoragePort } from './domain/ports/ports';
import { HttpEntitlementsClient, HttpFarmClient } from './infrastructure/clients/http-farm.client';
import { FarmEventsConsumer } from './infrastructure/consumers/farm-events.consumer';
import { OutboxWriter } from './infrastructure/persistence/outbox-writer';
import { PrismaMediaRepository } from './infrastructure/persistence/prisma-media.repository';
import { PrismaOutboxStore } from './infrastructure/persistence/prisma-outbox.store';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { createStorage } from './infrastructure/storage/storage.factory';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { MediaController } from './presentation/controllers/media.controller';

@Module({})
export class MediaModule implements NestModule {
  static register(config: MediaConfig): DynamicModule {
    return {
      module: MediaModule,
      imports: [
        LoggingModule.forRoot('media', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'media', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        HealthModule.forRoot(),
      ],
      controllers: [MediaController],
      providers: [
        { provide: MEDIA_CONFIG, useValue: config },
        PrismaService,
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: MediaRepository, useClass: PrismaMediaRepository },
        { provide: StoragePort, useFactory: () => createStorage(config) },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: FarmPort, useClass: HttpFarmClient },
        { provide: EntitlementsPort, useClass: HttpEntitlementsClient },
        { provide: OutboxStore, useClass: PrismaOutboxStore },
        ...outboxProviders({ intervalMs: config.OUTBOX_INTERVAL_MS }),
        OutboxWriter, MediaAccess, FarmEventsConsumer,
        { provide: 'MEDIA_LIMITS', useValue: { image: config.MAX_IMAGE_MB, document: config.MAX_DOCUMENT_MB, video: config.MAX_VIDEO_MB } },
        {
          provide: UploadMediaUseCase,
          inject: [MediaAccess, MediaRepository, StoragePort, IdGenerator, Clock, 'MEDIA_LIMITS'],
          useFactory: (...a: ConstructorParameters<typeof UploadMediaUseCase>) => new UploadMediaUseCase(...a),
        },
        GetMediaUseCase, DownloadMediaUseCase, ListMediaUseCase, DeleteMediaUseCase,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
