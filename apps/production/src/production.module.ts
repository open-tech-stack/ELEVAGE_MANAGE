import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule as LivenessModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { MessagingModule, OutboxStore, outboxProviders } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { PRODUCTION_CONFIG, ProductionConfig } from './config/production.config';
import { ProductionMapper } from './application/mappers';
import { ProductionAccess } from './application/services/production-access.service';
import { DeleteBatchEventUseCase, ListBatchEventsUseCase, RecordBatchEventUseCase } from './application/use-cases/batch-event.use-cases';
import { ApplyProtocolUseCase, GetProtocolUseCase, ListProtocolsUseCase, ListTemplateStatusUseCase, ValidateTemplateUseCase } from './application/use-cases/protocol.use-cases';
import { GetBatchStatsUseCase, GetProductionSummaryUseCase } from './application/use-cases/stats.use-cases';
import { CreateStockItemUseCase, DeleteStockItemUseCase, ListStockMovesUseCase, ListStockUseCase, MoveStockUseCase, UpdateStockItemUseCase } from './application/use-cases/stock.use-cases';
import { BatchEventRepository, EntitlementsPort, FarmPort, FinancePort, HealthPort, ProtocolApplicationRepository, StockRepository, TasksPort } from './domain/ports/ports';
import { HttpEntitlementsClient, HttpFarmClient, HttpHealthClient, HttpFinanceClient, HttpTasksClient } from './infrastructure/clients/http-clients';
import { FarmEventsConsumer } from './infrastructure/consumers/farm-events.consumer';
import { OutboxWriter } from './infrastructure/persistence/outbox-writer';
import { PrismaBatchEventRepository } from './infrastructure/persistence/prisma-batch-event.repository';
import { PrismaOutboxStore } from './infrastructure/persistence/prisma-outbox.store';
import { PrismaProtocolRepository } from './infrastructure/persistence/prisma-protocol.repository';
import { PrismaStockRepository } from './infrastructure/persistence/prisma-stock.repository';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { PrismaTemplateValidationRepository } from './infrastructure/persistence/prisma-template-validation.repository';
import { TemplateValidationRepository } from './domain/ports/ports';
import { ProductionPlatformController, TemplateStatusController } from './presentation/controllers/platform.controller';
import { PrismaPlatformStatsReader } from './infrastructure/persistence/prisma-platform-stats';
import { PlatformStatsReader } from './domain/ports/platform-stats';
import { ProductionController } from './presentation/controllers/production.controller';

const USE_CASES = [
  RecordBatchEventUseCase, ListBatchEventsUseCase, DeleteBatchEventUseCase, GetBatchStatsUseCase, GetProductionSummaryUseCase, ListStockUseCase, CreateStockItemUseCase, UpdateStockItemUseCase,
  DeleteStockItemUseCase, MoveStockUseCase, ListStockMovesUseCase, ListProtocolsUseCase, GetProtocolUseCase, ApplyProtocolUseCase,
  ListTemplateStatusUseCase, ValidateTemplateUseCase,
];

@Module({})
export class ProductionAppModule implements NestModule {
  static register(config: ProductionConfig): DynamicModule {
    return {
      module: ProductionAppModule,
      imports: [
        LoggingModule.forRoot('production', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'production', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        LivenessModule.forRoot(),
      ],
      controllers: [ProductionController, ProductionPlatformController, TemplateStatusController],
      providers: [
        { provide: PRODUCTION_CONFIG, useValue: config },
        PrismaService,
        { provide: TemplateValidationRepository, useClass: PrismaTemplateValidationRepository },
        { provide: PlatformStatsReader, useClass: PrismaPlatformStatsReader },
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        PrismaStockRepository,
        { provide: StockRepository, useExisting: PrismaStockRepository },
        { provide: BatchEventRepository, useClass: PrismaBatchEventRepository },
        { provide: ProtocolApplicationRepository, useClass: PrismaProtocolRepository },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: FarmPort, useClass: HttpFarmClient },
        { provide: EntitlementsPort, useClass: HttpEntitlementsClient },
        { provide: TasksPort, useClass: HttpTasksClient },
        { provide: HealthPort, useClass: HttpHealthClient },
        { provide: FinancePort, useClass: HttpFinanceClient },
        { provide: OutboxStore, useClass: PrismaOutboxStore },
        ...outboxProviders({ intervalMs: config.OUTBOX_INTERVAL_MS }),
        OutboxWriter, ProductionMapper, ProductionAccess, FarmEventsConsumer,
        ...USE_CASES,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
