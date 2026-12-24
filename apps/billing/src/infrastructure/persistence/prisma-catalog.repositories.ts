import { Injectable } from '@nestjs/common';
import { Plan } from '../../domain/plan.entity';
import { PaymentMethodRecord, PaymentMethodRepository, PlanRepository } from '../../domain/ports/repositories';
import { PrismaService } from '../prisma/prisma.service';
import { PlanMapper } from './billing.persistence-mappers';

@Injectable()
export class PrismaPlanRepository extends PlanRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  async list(opts?: { onlyActive?: boolean }): Promise<Plan[]> {
    const rows = await this.prisma.plan.findMany({ where: opts?.onlyActive ? { active: true } : undefined, orderBy: [{ sortOrder: 'asc' }, { priceMonthly: 'asc' }] });
    return rows.map(PlanMapper.toDomain);
  }
  async find(id: string): Promise<Plan | null> { const r = await this.prisma.plan.findUnique({ where: { id } }); return r ? PlanMapper.toDomain(r) : null; }
  async save(plan: Plan): Promise<void> {
    const row = PlanMapper.toRow(plan);
    const { id, ...rest } = row; void id;
    await this.prisma.plan.upsert({ where: { id: row.id }, create: row, update: rest });
  }
  count(): Promise<number> { return this.prisma.plan.count(); }
}

@Injectable()
export class PrismaPaymentMethodRepository extends PaymentMethodRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  async list(): Promise<PaymentMethodRecord[]> {
    return (await this.prisma.paymentMethod.findMany({ orderBy: { code: 'asc' } })).map(({ updatedAt, ...m }) => (void updatedAt, m));
  }
  async find(code: string): Promise<PaymentMethodRecord | null> {
    const r = await this.prisma.paymentMethod.findUnique({ where: { code } });
    if (!r) return null;
    const { updatedAt, ...m } = r; void updatedAt;
    return m;
  }
  async save(m: PaymentMethodRecord): Promise<void> {
    const { code, ...rest } = m;
    await this.prisma.paymentMethod.upsert({ where: { code }, create: m, update: rest });
  }
}
