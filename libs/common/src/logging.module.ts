import { DynamicModule, Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { RequestContextStore } from './context/request-context';

/** Journaux JSON avec identifiant de corrélation ; secrets masqués. */
@Module({})
export class LoggingModule {
  static forRoot(service: string, level = 'info', pretty = false): DynamicModule {
    return {
      module: LoggingModule,
      imports: [LoggerModule.forRoot({
        pinoHttp: {
          level,
          base: { service },
          genReqId: (req) => (req as unknown as { correlationId?: string }).correlationId ?? '',
          mixin: () => ({ correlationId: RequestContextStore.correlationId() }),
          redact: { paths: ['req.headers.authorization', 'req.headers.cookie', 'req.body.code', 'req.body.currentCode', 'req.body.newCode', 'req.body.refreshToken', 'res.headers["set-cookie"]'], censor: '[masqué]' },
          autoLogging: { ignore: (req) => (req.url ?? '').startsWith('/health') },
          transport: pretty ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
        },
        exclude: [],
      })],
    };
  }
}
