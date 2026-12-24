import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule } from '@elevage/discovery';
import { MessagingModule, OutboxStore, outboxProviders } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { BILLING_CONFIG, BillingConfig } from './config/billing.config';
import { BillingMapper } from './application/mappers';
import { BillingSupport } from './application/services/billing-support.service';
import { SubscriptionApplier } from './application/services/subscription-applier.service';
import { GetQuoteUseCase, ListPaymentMethodsUseCase, ListPlansUseCase, UpdatePaymentMethodUseCase, UpsertPlanUseCase } from './application/use-cases/catalog.use-cases';
import { ActivateFreePlanUseCase, CancelDeclarationUseCase, ListPaymentsUseCase, RecordManualPaymentUseCase, RejectPaymentUseCase, SubmitDeclarationUseCase, VerifyPaymentUseCase } from './application/use-cases/payment.use-cases';
import { GetEntitlementsUseCase, GetMySubscriptionUseCase, GetSubscriptionUseCase, ListSubscriptionsUseCase, ManageSubscriptionUseCase, ScanExpirationsUseCase } from './application/use-cases/subscription.use-cases';
import { PaymentMethodRepository, PaymentRepository, PlanRepository, SubscriptionRepository, UnitOfWork } from './domain/ports/repositories';
import { OutboxWriter } from './infrastructure/persistence/outbox-writer';
import { PrismaPaymentMethodRepository, PrismaPlanRepository } from './infrastructure/persistence/prisma-catalog.repositories';
import { PrismaOutboxStore } from './infrastructure/persistence/prisma-outbox.store';
import { PrismaPaymentRepository } from './infrastructure/persistence/prisma-payment.repository';
import { PrismaSubscriptionRepository } from './infrastructure/persistence/prisma-subscription.repository';
import { PrismaUnitOfWork } from './infrastructure/persistence/prisma-unit-of-work';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { DefaultCatalogSeeder } from './infrastructure/seed/default-catalog.seeder';
import { ExpiryScheduler } from './infrastructure/seed/expiry-scheduler';
import { InternalController } from './presentation/controllers/internal.controller';
import { PaymentsController } from './presentation/controllers/payments.controller';
import { PlansController } from './presentation/controllers/plans.controller';
import { SubscriptionsController } from './presentation/controllers/subscriptions.controller';

const USE_CASES = [
  ListPlansUseCase, UpsertPlanUseCase, ListPaymentMethodsUseCase, UpdatePaymentMethodUseCase, GetQuoteUseCase,
  SubmitDeclarationUseCase, CancelDeclarationUseCase, VerifyPaymentUseCase, RejectPaymentUseCase, RecordManualPaymentUseCase, ActivateFreePlanUseCase, ListPaymentsUseCase,
  GetMySubscriptionUseCase, GetEntitlementsUseCase, ListSubscriptionsUseCase, GetSubscriptionUseCase, ManageSubscriptionUseCase, ScanExpirationsUseCase,
];

@Module({})
export class BillingModule implements NestModule {
  static register(config: BillingConfig): DynamicModule {
    return {
      module: BillingModule,
      imports: [
        LoggingModule.forRoot('billing', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY, internalKey: config.INTERNAL_API_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'billing', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        HealthModule.forRoot(),
      ],
      controllers: [PlansController, PaymentsController, SubscriptionsController, InternalController],
      providers: [
        { provide: BILLING_CONFIG, useValue: config },
        PrismaService,
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: UnitOfWork, useClass: PrismaUnitOfWork },
        { provide: PlanRepository, useClass: PrismaPlanRepository },
        { provide: PaymentMethodRepository, useClass: PrismaPaymentMethodRepository },
        { provide: PaymentRepository, useClass: PrismaPaymentRepository },
        { provide: SubscriptionRepository, useClass: PrismaSubscriptionRepository },
        { provide: OutboxStore, useClass: PrismaOutboxStore },
        ...outboxProviders({ intervalMs: config.OUTBOX_INTERVAL_MS }),
        OutboxWriter, BillingMapper, BillingSupport, SubscriptionApplier, DefaultCatalogSeeder, ExpiryScheduler,
        ...USE_CASES,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
