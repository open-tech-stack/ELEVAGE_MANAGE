import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule as LivenessModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { MessagingModule } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { NOTIFICATIONS_CONFIG, NotificationsConfig } from './config/notifications.config';
import { NotificationMapper } from './application/mappers';
import { EventNotifier } from './application/services/event-notifier.service';
import {
  AnnouncementAdminUseCases, DeleteNotificationUseCase, ListActiveAnnouncementsUseCase, ListNotificationsUseCase, ListSmsUseCase, MarkAllReadUseCase, MarkAnnouncementReadUseCase,
  MarkNotificationReadUseCase, PreferencesUseCase, UnreadCountUseCase,
} from './application/use-cases/notification.use-cases';
import { AccountPort, AnnouncementRepository, NotificationRepository, PreferenceRepository, SmsProvider, SmsRepository } from './domain/ports/ports';
import { HttpAccountClient } from './infrastructure/clients/http-account.client';
import { EventsConsumer } from './infrastructure/consumers/events.consumer';
import { PrismaAnnouncementRepository } from './infrastructure/persistence/prisma-announcement.repository';
import { PrismaNotificationRepository } from './infrastructure/persistence/prisma-notification.repository';
import { PrismaPreferenceRepository } from './infrastructure/persistence/prisma-preference.repository';
import { PrismaSmsRepository } from './infrastructure/persistence/prisma-sms.repository';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { SimulatedSmsProvider } from './infrastructure/sms/simulated-sms.provider';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { NotificationsController } from './presentation/controllers/notifications.controller';

const USE_CASES = [
  ListNotificationsUseCase, UnreadCountUseCase, MarkNotificationReadUseCase, MarkAllReadUseCase, DeleteNotificationUseCase, PreferencesUseCase,
  ListActiveAnnouncementsUseCase, MarkAnnouncementReadUseCase, AnnouncementAdminUseCases, ListSmsUseCase,
];

@Module({})
export class NotificationsAppModule implements NestModule {
  static register(config: NotificationsConfig): DynamicModule {
    return {
      module: NotificationsAppModule,
      imports: [
        LoggingModule.forRoot('notifications', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'notifications', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        LivenessModule.forRoot(),
      ],
      controllers: [NotificationsController],
      providers: [
        { provide: NOTIFICATIONS_CONFIG, useValue: config },
        PrismaService,
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: NotificationRepository, useClass: PrismaNotificationRepository },
        { provide: AnnouncementRepository, useClass: PrismaAnnouncementRepository },
        { provide: SmsRepository, useClass: PrismaSmsRepository },
        { provide: PreferenceRepository, useClass: PrismaPreferenceRepository },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: AccountPort, useClass: HttpAccountClient },
        { provide: SmsProvider, useClass: SimulatedSmsProvider },
        NotificationMapper, EventNotifier, EventsConsumer,
        ...USE_CASES,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
