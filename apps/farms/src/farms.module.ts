import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { MessagingModule, OutboxStore, outboxProviders } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { FARMS_CONFIG, FarmsConfig } from './config/farms.config';
import { FarmsMapper } from './application/mappers';
import { FarmAccess } from './application/services/farm-access.service';
import { ListBatchesUseCase, ManageBatchUseCase, StartBatchUseCase } from './application/use-cases/batch.use-cases';
import { CreateFarmUseCase, DeleteFarmUseCase, GetFarmContentProfileUseCase, GetFarmUseCase, ListMyFarmsUseCase, UpdateFarmUseCase, SetFarmSuspensionUseCase } from './application/use-cases/farm.use-cases';
import { AddMemberUseCase, ListMembersUseCase, RemoveMemberUseCase, ResetMemberCodeUseCase, UpdateMemberUseCase } from './application/use-cases/member.use-cases';
import { AccountsPort, EntitlementsPort } from './domain/ports/peers';
import { BatchRepository, FarmRepository, MemberRepository } from './domain/ports/repositories';
import { HttpAccountsClient, HttpEntitlementsClient } from './infrastructure/clients/http-peers';
import { OutboxWriter } from './infrastructure/persistence/outbox-writer';
import { PrismaBatchRepository } from './infrastructure/persistence/prisma-batch.repository';
import { PlatformFarmsReader } from './domain/ports/platform-reader';
import { PrismaPlatformFarmsReader } from './infrastructure/persistence/prisma-platform-reader';
import { PrismaFarmRepository } from './infrastructure/persistence/prisma-farm.repository';
import { PrismaMemberRepository } from './infrastructure/persistence/prisma-member.repository';
import { PrismaOutboxStore } from './infrastructure/persistence/prisma-outbox.store';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { BatchesController } from './presentation/controllers/batches.controller';
import { FarmsController } from './presentation/controllers/farms.controller';
import { InternalFarmsController } from './presentation/controllers/internal-farms.controller';
import { MembersController } from './presentation/controllers/members.controller';

const USE_CASES = [
  CreateFarmUseCase, UpdateFarmUseCase, DeleteFarmUseCase, ListMyFarmsUseCase, GetFarmUseCase, GetFarmContentProfileUseCase,
  SetFarmSuspensionUseCase, AddMemberUseCase, UpdateMemberUseCase, RemoveMemberUseCase, ListMembersUseCase, ResetMemberCodeUseCase, StartBatchUseCase, ManageBatchUseCase, ListBatchesUseCase,
];

@Module({})
export class FarmsModule implements NestModule {
  static register(config: FarmsConfig): DynamicModule {
    return {
      module: FarmsModule,
      imports: [
        LoggingModule.forRoot('farms', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY, internalKey: config.INTERNAL_API_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'farms', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        HealthModule.forRoot(),
      ],
      controllers: [FarmsController, MembersController, BatchesController, InternalFarmsController],
      providers: [
        { provide: FARMS_CONFIG, useValue: config },
        PrismaService,
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: FarmRepository, useClass: PrismaFarmRepository },
        { provide: PlatformFarmsReader, useClass: PrismaPlatformFarmsReader },
        { provide: MemberRepository, useClass: PrismaMemberRepository },
        { provide: BatchRepository, useClass: PrismaBatchRepository },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: EntitlementsPort, useClass: HttpEntitlementsClient },
        { provide: AccountsPort, useClass: HttpAccountsClient },
        { provide: OutboxStore, useClass: PrismaOutboxStore },
        ...outboxProviders({ intervalMs: config.OUTBOX_INTERVAL_MS }),
        OutboxWriter, FarmsMapper, FarmAccess,
        ...USE_CASES,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
