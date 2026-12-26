import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { CONTENT_CONFIG, ContentConfig } from '../../config/content.config';
import { PrismaClient } from './generated/client';

/** Connexion à la base du service. Le schéma PostgreSQL vient du paramètre ?schema= de l'adresse (« content » par défaut). */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  readonly schema: string;
  constructor(@Inject(CONTENT_CONFIG) config: ContentConfig) {
    const schema = new URL(config.CONTENT_DATABASE_URL.replace(/^postgres(ql)?:/, 'http:')).searchParams.get('schema') ?? 'content';
    super({ adapter: new PrismaPg({ connectionString: config.CONTENT_DATABASE_URL }, { schema }) });
    this.schema = schema;
  }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
