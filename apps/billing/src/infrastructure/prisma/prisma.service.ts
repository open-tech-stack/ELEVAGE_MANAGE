import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { BILLING_CONFIG, BillingConfig } from '../../config/billing.config';
import { PrismaClient } from './generated/client';

/** Connexion à la base du service. Le schéma PostgreSQL vient du paramètre ?schema= de l'adresse (« billing » par défaut). */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  readonly schema: string;
  constructor(@Inject(BILLING_CONFIG) config: BillingConfig) {
    const schema = new URL(config.BILLING_DATABASE_URL.replace(/^postgres(ql)?:/, 'http:')).searchParams.get('schema') ?? 'billing';
    super({ adapter: new PrismaPg({ connectionString: config.BILLING_DATABASE_URL }, { schema }) });
    this.schema = schema;
  }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
