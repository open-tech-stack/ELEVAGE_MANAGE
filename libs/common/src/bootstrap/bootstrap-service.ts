import { ClassSerializerInterceptor, INestApplication, Logger as NestLogger, RequestMethod, ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import helmet from 'helmet';
import { AllExceptionsFilter } from '../errors/all-exceptions.filter';
import { ValidationError } from '../errors/domain-error';
import { ErrorCode } from '@elevage/contracts';

export interface BootstrapOptions {
  module: unknown;
  name: string;
  title: string;
  description: string;
  port: number;
  host?: string;
  swagger?: boolean;
  corsOrigins?: string;
  /** Préfixe global, par défaut « api ». */
  prefix?: string;
  /** Routes hors préfixe (santé). */
  excludeFromPrefix?: string[];
  bearerAuth?: boolean;
  /** Derrière un proxy (passerelle, Caddy…) : nombre de sauts de confiance pour lire l'IP réelle. */
  trustProxy?: number;
  /** Adresse d'un document OpenAPI déjà prêt (passerelle) : Swagger UI le charge au lieu de décrire ce service. */
  swaggerUrl?: string;
}

/** Réglages communs (sécurité, validation, version d'API, erreurs). Aussi utilisés par les tests de bout en bout. */
export function configureApp(app: INestApplication, opts: Pick<BootstrapOptions, 'corsOrigins' | 'prefix' | 'excludeFromPrefix'> = {}): void {
  app.use(helmet());
  app.enableCors({ origin: (opts.corsOrigins ?? '').split(',').map((s) => s.trim()).filter(Boolean), credentials: true });
  app.setGlobalPrefix(opts.prefix ?? 'api', { exclude: (opts.excludeFromPrefix ?? ['health/live', 'health/ready']).map((path) => ({ path, method: RequestMethod.GET })) });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: false },
    exceptionFactory: (errors) => new ValidationError('Données invalides', ErrorCode.Validation,
      errors.map((e) => ({ field: e.property, errors: Object.values(e.constraints ?? {}) }))),
  }));
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
}

/** Démarrage identique pour tous les services : sécurité, validation, version d'API, Swagger, arrêt propre. */
export async function bootstrapService(opts: BootstrapOptions): Promise<INestApplication> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const app = await NestFactory.create(opts.module as any, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  if (opts.trustProxy) (app as unknown as { set(k: string, v: unknown): void }).set('trust proxy', opts.trustProxy);
  configureApp(app, opts);
  app.enableShutdownHooks();

  if (opts.swagger !== false) {
    const builder = new DocumentBuilder().setTitle(opts.title).setDescription(opts.description).setVersion('1.0');
    if (opts.bearerAuth !== false) builder.addBearerAuth();
    const doc = SwaggerModule.createDocument(app, builder.build());
    SwaggerModule.setup('docs', app, doc, opts.swaggerUrl ? { swaggerUrl: opts.swaggerUrl } : { jsonDocumentUrl: 'docs-json' });
  }
  await app.listen(opts.port, opts.host ?? '0.0.0.0');
  new NestLogger(opts.name).log(`${opts.title} à l'écoute sur ${opts.host ?? '0.0.0.0'}:${opts.port}${opts.swagger !== false ? ' (Swagger : /docs)' : ''}`);
  return app;
}
