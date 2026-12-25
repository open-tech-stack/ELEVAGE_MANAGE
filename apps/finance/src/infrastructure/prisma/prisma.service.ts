import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { FINANCE_CONFIG, FinanceConfig } from '../../config/finance.config';
import { PrismaClient } from './generated/client';

/** Connexion à la base du service. Le schéma PostgreSQL vient du paramètre ?schema= de l'adresse (« finance » par défaut). */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  readonly schema: string;
  constructor(@Inject(FINANCE_CONFIG) config: FinanceConfig) {
    const schema = new URL(config.FINANCE_DATABASE_URL.replace(/^postgres(ql)?:/, 'http:')).searchParams.get('schema') ?? 'finance';
    super({ adapter: new PrismaPg({ connectionString: config.FINANCE_DATABASE_URL }, { schema }) });
    this.schema = schema;
  }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
