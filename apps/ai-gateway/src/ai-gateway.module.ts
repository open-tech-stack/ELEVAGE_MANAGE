import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { Clock, CorrelationMiddleware, HealthModule, LoggingModule, SystemClock } from '@elevage/common';
import { DiscoveryModule, PEER_OPTIONS, PeerHttpClient } from '@elevage/discovery';
import { SecurityModule } from '@elevage/security';
import { AI_CONFIG, AiConfig } from './config/ai.config';
import { PromptBuilder } from './application/services/prompt-builder';
import { AskAssistantUseCase, AssistantAccess, ClearHistoryUseCase, GetUsageUseCase, ListHistoryUseCase, RateExchangeUseCase, RatingStatsUseCase } from './application/use-cases/assistant.use-cases';
import { EntitlementsPort, ExchangeRepository, FarmContextPort, LlmProvider, UsageRepository } from './domain/ports/ports';
import { HttpEntitlementsClient, HttpFarmContextClient } from './infrastructure/clients/http-peers';
import { OpenRouterProvider } from './infrastructure/llm/openrouter.provider';
import { PrismaExchangeRepository } from './infrastructure/persistence/prisma-exchange.repository';
import { PrismaUsageRepository } from './infrastructure/persistence/prisma-usage.repository';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { AssistantController } from './presentation/controllers/assistant.controller';

@Module({})
export class AiGatewayModule implements NestModule {
  static register(config: AiConfig): DynamicModule {
    return {
      module: AiGatewayModule,
      imports: [
        LoggingModule.forRoot('ai-gateway', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL, self: config.SERVICE_PUBLIC_URL ? { name: 'ai-gateway', url: config.SERVICE_PUBLIC_URL } : undefined }),
        HealthModule.forRoot(),
      ],
      controllers: [AssistantController],
      providers: [
        { provide: AI_CONFIG, useValue: config },
        PrismaService,
        { provide: Clock, useClass: SystemClock },
        { provide: UsageRepository, useClass: PrismaUsageRepository },
        { provide: ExchangeRepository, useClass: PrismaExchangeRepository },
        { provide: PEER_OPTIONS, useValue: { internalKey: config.INTERNAL_API_KEY, timeoutMs: config.PEER_TIMEOUT_MS } },
        PeerHttpClient,
        { provide: EntitlementsPort, useClass: HttpEntitlementsClient },
        { provide: FarmContextPort, useClass: HttpFarmContextClient },
        // Changer de fournisseur = ajouter une classe qui étend LlmProvider et la brancher ici.
        { provide: LlmProvider, useClass: OpenRouterProvider },
        PromptBuilder, AssistantAccess, AskAssistantUseCase, GetUsageUseCase, ListHistoryUseCase, RateExchangeUseCase, ClearHistoryUseCase, RatingStatsUseCase,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
