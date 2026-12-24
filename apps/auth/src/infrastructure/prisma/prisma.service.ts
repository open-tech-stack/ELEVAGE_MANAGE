import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { AUTH_CONFIG, AuthConfig } from '../../config/auth.config';
import { PrismaClient } from './generated/client';

/** Connexion à la base du service. Le schéma PostgreSQL vient du paramètre ?schema= de l'adresse (« auth » par défaut). */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  readonly schema: string;
  constructor(@Inject(AUTH_CONFIG) config: AuthConfig) {
    const schema = new URL(config.AUTH_DATABASE_URL.replace(/^postgres(ql)?:/, 'http:')).searchParams.get('schema') ?? 'auth';
    super({ adapter: new PrismaPg({ connectionString: config.AUTH_DATABASE_URL }, { schema }) });
    this.schema = schema;
  }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
