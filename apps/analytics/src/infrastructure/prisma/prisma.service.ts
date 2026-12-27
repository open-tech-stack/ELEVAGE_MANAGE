import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { ANALYTICS_CONFIG, AnalyticsConfig } from '../../config/analytics.config';
import { PrismaClient } from './generated/client';

/** Connexion à la base du service. Le schéma PostgreSQL vient du paramètre ?schema= de l'adresse (« analytics » par défaut). */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  readonly schema: string;
  constructor(@Inject(ANALYTICS_CONFIG) config: AnalyticsConfig) {
    const schema = new URL(config.ANALYTICS_DATABASE_URL.replace(/^postgres(ql)?:/, 'http:')).searchParams.get('schema') ?? 'analytics';
    super({ adapter: new PrismaPg({ connectionString: config.ANALYTICS_DATABASE_URL }, { schema }) });
    this.schema = schema;
  }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
