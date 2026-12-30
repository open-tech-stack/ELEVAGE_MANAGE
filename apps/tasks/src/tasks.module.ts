import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { MessagingModule, OutboxStore, outboxProviders } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { TASKS_CONFIG, TasksConfig } from './config/tasks.config';
import { TaskMapper } from './application/mappers';
import { TaskAccess } from './application/services/task-access.service';
import { CancelTaskUseCase, CompleteTaskUseCase, CreateTaskUseCase, DeleteTaskUseCase, GetSummaryUseCase, GetTaskUseCase, ListMyTasksUseCase, ListTasksUseCase, RequestPostponeUseCase, ReviewTaskUseCase, UpdateTaskUseCase } from './application/use-cases/task.use-cases';
import { EntitlementsPort, FarmPort, TaskRepository } from './domain/ports/ports';
import { HttpEntitlementsClient, HttpFarmClient } from './infrastructure/clients/http-farm.client';
import { FarmEventsConsumer } from './infrastructure/consumers/farm-events.consumer';
import { OutboxWriter } from './infrastructure/persistence/outbox-writer';
import { PrismaOutboxStore } from './infrastructure/persistence/prisma-outbox.store';
import { PrismaTaskRepository } from './infrastructure/persistence/prisma-task.repository';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { TasksPlatformController } from './presentation/controllers/platform.controller';
import { PrismaPlatformStatsReader } from './infrastructure/persistence/prisma-platform-stats';
import { PlatformStatsReader } from './domain/ports/platform-stats';
import { TasksController } from './presentation/controllers/tasks.controller';

const USE_CASES = [CreateTaskUseCase, UpdateTaskUseCase, CompleteTaskUseCase, CancelTaskUseCase, DeleteTaskUseCase, GetTaskUseCase, ListTasksUseCase, ListMyTasksUseCase, GetSummaryUseCase, RequestPostponeUseCase, ReviewTaskUseCase];

@Module({})
export class TasksModule implements NestModule {
  static register(config: TasksConfig): DynamicModule {
    return {
      module: TasksModule,
      imports: [
        LoggingModule.forRoot('tasks', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'tasks', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        HealthModule.forRoot(),
      ],
      controllers: [TasksController, TasksPlatformController],
      providers: [
        { provide: TASKS_CONFIG, useValue: config },
        PrismaService,
        { provide: PlatformStatsReader, useClass: PrismaPlatformStatsReader },
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: TaskRepository, useClass: PrismaTaskRepository },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: FarmPort, useClass: HttpFarmClient },
        { provide: EntitlementsPort, useClass: HttpEntitlementsClient },
        { provide: OutboxStore, useClass: PrismaOutboxStore },
        ...outboxProviders({ intervalMs: config.OUTBOX_INTERVAL_MS }),
        OutboxWriter, TaskMapper, TaskAccess, FarmEventsConsumer,
        ...USE_CASES,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
