import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CorrelationMiddleware, HealthModule, LoggingModule } from '@elevage/common';
import { DiscoveryModule } from '@elevage/discovery';
import { SecurityModule } from '@elevage/security';
import { GATEWAY_CONFIG, GatewayConfig } from './config/gateway.config';
import { DocsController } from './docs/docs.controller';
import { OpenApiAggregator } from './docs/openapi-aggregator.service';
import { ProxyController } from './proxy/proxy.controller';
import { ProxyService } from './proxy/proxy.service';
import { RateLimitGuard } from './rate-limit/rate-limit.guard';
import { MemoryRateLimitStore, RateLimitStore, RedisRateLimitStore } from './rate-limit/rate-limit.store';
import { RouteTable, parseRoutes } from './routing/route-table';
import { ServicesStatusController } from './status/services-status.controller';

@Module({})
export class GatewayModule implements NestModule {
  static register(config: GatewayConfig): DynamicModule {
    return {
      module: GatewayModule,
      imports: [
        LoggingModule.forRoot('gateway', config.LOG_LEVEL, config.NODE_ENV === 'development'),
        SecurityModule.forRoot({ publicKeyBase64: config.JWT_PUBLIC_KEY }),
        JwtModule.register({}),
        DiscoveryModule.forRoot({ driver: config.DISCOVERY_DRIVER, consulUrl: config.CONSUL_URL }),
        HealthModule.forRoot(),
      ],
      // Les routes propres à la passerelle passent AVANT le relais universel.
      controllers: [ServicesStatusController, DocsController, ProxyController],
      providers: [
        { provide: GATEWAY_CONFIG, useValue: config },
        { provide: RouteTable, useFactory: () => new RouteTable(parseRoutes(config.GATEWAY_ROUTES)) },
        { provide: RateLimitStore, useFactory: () => (config.RATE_LIMIT_DRIVER === 'redis' ? new RedisRateLimitStore(config.REDIS_URL) : new MemoryRateLimitStore()) },
        RateLimitGuard, ProxyService, OpenApiAggregator,
      ],
    };
  }
  configure(consumer: MiddlewareConsumer): void { consumer.apply(CorrelationMiddleware).forRoutes('*path'); }
}
