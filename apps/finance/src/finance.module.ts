import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule as LivenessModule, IdGenerator, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { MessagingModule, OutboxStore, outboxProviders } from '@elevage/messaging';
import { SecurityModule } from '@elevage/security';
import { FINANCE_CONFIG, FinanceConfig } from './config/finance.config';
import { FinanceMapper } from './application/mappers';
import { FinanceAccess } from './application/services/finance-access.service';
import { DeleteExpenseUseCase, ExpenseLoader, ListExpensesUseCase, RecordExpenseUseCase, ReviewExpenseUseCase, UpdateExpenseUseCase } from './application/use-cases/expense.use-cases';
import { AdjustPayrollUseCase, CreatePayrollUseCase, DeletePayrollUseCase, ListPayrollUseCase, PayPayrollUseCase, PayrollLoader, ProposePayrollUseCase } from './application/use-cases/payroll.use-cases';
import { DeleteSaleUseCase, ListSalesUseCase, RecordSaleUseCase, SaleLoader, UpdateSaleUseCase } from './application/use-cases/sale.use-cases';
import { GetFinanceSummaryUseCase, GetSoldAnimalsUseCase } from './application/use-cases/summary.use-cases';
import { EntitlementsPort, ExpenseRepository, FarmPort, PayrollRepository, SaleRepository, WithdrawalPort } from './domain/ports/ports';
import { HttpEntitlementsClient, HttpFarmClient, HttpWithdrawalClient } from './infrastructure/clients/http-clients';
import { FarmEventsConsumer } from './infrastructure/consumers/farm-events.consumer';
import { OutboxWriter } from './infrastructure/persistence/outbox-writer';
import { PrismaExpenseRepository } from './infrastructure/persistence/prisma-expense.repository';
import { PrismaOutboxStore } from './infrastructure/persistence/prisma-outbox.store';
import { PrismaPayrollRepository } from './infrastructure/persistence/prisma-payroll.repository';
import { PrismaSaleRepository } from './infrastructure/persistence/prisma-sale.repository';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { UuidV7Generator } from './infrastructure/uuid-v7.generator';
import { FinanceController } from './presentation/controllers/finance.controller';

const USE_CASES = [
  RecordExpenseUseCase, UpdateExpenseUseCase, DeleteExpenseUseCase, ReviewExpenseUseCase, AdjustPayrollUseCase, ListExpensesUseCase, ExpenseLoader,
  RecordSaleUseCase, UpdateSaleUseCase, DeleteSaleUseCase, ListSalesUseCase, SaleLoader,
  ProposePayrollUseCase, CreatePayrollUseCase, PayPayrollUseCase, DeletePayrollUseCase, ListPayrollUseCase, PayrollLoader, GetFinanceSummaryUseCase, GetSoldAnimalsUseCase,
];

@Module({})
export class FinanceAppModule implements NestModule {
  static register(config: FinanceConfig): DynamicModule {
    return {
      module: FinanceAppModule,
      imports: [
        LoggingModule.forRoot('finance', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'finance', url: config.SERVICE_PUBLIC_URL } : undefined }),
        MessagingModule.forRoot({ driver: config.EVENT_BUS_DRIVER, redisUrl: config.REDIS_URL }),
        LivenessModule.forRoot(),
      ],
      controllers: [FinanceController],
      providers: [
        { provide: FINANCE_CONFIG, useValue: config },
        PrismaService,
        { provide: Clock, useClass: SystemClock },
        { provide: IdGenerator, useClass: UuidV7Generator },
        { provide: ExpenseRepository, useClass: PrismaExpenseRepository },
        { provide: SaleRepository, useClass: PrismaSaleRepository },
        { provide: PayrollRepository, useClass: PrismaPayrollRepository },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: FarmPort, useClass: HttpFarmClient },
        { provide: EntitlementsPort, useClass: HttpEntitlementsClient },
        { provide: WithdrawalPort, useClass: HttpWithdrawalClient },
        { provide: OutboxStore, useClass: PrismaOutboxStore },
        ...outboxProviders({ intervalMs: config.OUTBOX_INTERVAL_MS }),
        OutboxWriter, FinanceMapper, FinanceAccess, FarmEventsConsumer,
        ...USE_CASES,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
