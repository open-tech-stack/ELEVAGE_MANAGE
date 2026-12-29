import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { FeatureKey, type Page } from '@elevage/contracts';
import { MemberNotInFarmError, PayrollAlreadyExistsError, PayrollNotFoundError } from '../../domain/errors';
import { Payroll } from '../../domain/payroll.entity';
import { FarmPort, PageRequest, PayrollRepository } from '../../domain/ports/ports';
import { FinanceMapper } from '../mappers';
import { FinanceAccess } from '../services/finance-access.service';
import { PayrollProposalView, PayrollView } from '../views';
import type { Caller } from './expense.use-cases';

/** Hypothèses de calcul pour les rémunérations non mensuelles ; le propriétaire corrige le montant réel à la création. */
export const WEEKLY_UNITS = 4;
export const DAILY_UNITS = 26;
const unitsFor = (period: string): number => (period === 'WEEKLY' ? WEEKLY_UNITS : period === 'DAILY' ? DAILY_UNITS : 1);

/** Propose la paie du mois à partir des rémunérations saisies dans l'équipe (service farms, visibles du propriétaire seulement). */
@Injectable()
export class ProposePayrollUseCase {
  constructor(private readonly access: FinanceAccess, private readonly farms: FarmPort, private readonly payroll: PayrollRepository) {}
  async execute(c: Caller & { farmId: string; month: string }): Promise<PayrollProposalView> {
    const farm = await this.access.owner(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Payroll);
    const members = (await this.farms.members(c.farmId, c.bearer)).filter((m) => m.active && m.remuneration);
    const existing = new Set((await this.payroll.existingForMonth(c.farmId, c.month, members.map((m) => m.userId))).map((p) => p.snapshot.memberUserId));
    return {
      month: c.month,
      lines: members.map((m) => { const r = m.remuneration!; const units = unitsFor(r.period); return { userId: m.userId, name: m.name, role: m.role, period: r.period, rate: r.amount, units, suggestedAmount: r.amount * units, alreadyCreated: existing.has(m.userId) }; }),
      assumptions: { weeklyUnits: WEEKLY_UNITS, dailyUnits: DAILY_UNITS },
    };
  }
}

/** Crée les lignes de paie du mois, toutes ou aucune. Le propriétaire fixe les montants réels. */
@Injectable()
export class CreatePayrollUseCase {
  constructor(private readonly access: FinanceAccess, private readonly farms: FarmPort, private readonly payroll: PayrollRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: FinanceMapper) {}

  async execute(c: Caller & { farmId: string; month: string; entries: Array<{ userId: string; amount: number; note?: string | null }> }): Promise<PayrollView[]> {
    const farm = await this.access.owner(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Payroll);
    const members = new Map((await this.farms.members(c.farmId, c.bearer)).filter((m) => m.active).map((m) => [m.userId, m]));
    const now = this.clock.now();
    const seen = new Set<string>();
    const rows = c.entries.map((e) => {
      const m = members.get(e.userId);
      if (!m || seen.has(e.userId)) throw new MemberNotInFarmError();
      seen.add(e.userId);
      return Payroll.create({ id: this.ids.next(), farmId: farm.farmId, ownerId: farm.ownerId, memberUserId: m.userId, memberName: m.name, month: c.month, amount: e.amount, note: e.note, now });
    });
    const dup = await this.payroll.existingForMonth(c.farmId, c.month, rows.map((r) => r.snapshot.memberUserId));
    if (dup.length) throw new PayrollAlreadyExistsError(dup.map((d) => d.snapshot.memberName));
    await this.payroll.saveAll(rows);
    return rows.map((r) => this.mapper.payroll(r));
  }
}

@Injectable()
export class PayrollLoader {
  constructor(private readonly access: FinanceAccess, private readonly payroll: PayrollRepository) {}
  async load(id: string, bearer: string) {
    const p = await this.payroll.find(id);
    if (!p) throw new PayrollNotFoundError();
    const farm = await this.access.ownerOf(p.snapshot.farmId, bearer, () => new PayrollNotFoundError());
    return { p, farm };
  }
}

@Injectable()
export class PayPayrollUseCase {
  constructor(private readonly loader: PayrollLoader, private readonly access: FinanceAccess, private readonly payroll: PayrollRepository, private readonly clock: Clock, private readonly mapper: FinanceMapper) {}
  async execute(c: Caller & { payrollId: string; paidOn?: Date }): Promise<PayrollView> {
    const { p, farm } = await this.loader.load(c.payrollId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Payroll);
    const now = this.clock.now();
    p.pay(c.paidOn ?? now, now, c.userId);
    await this.payroll.save(p);
    return this.mapper.payroll(p);
  }
}

@Injectable()
export class AdjustPayrollUseCase {
  constructor(private readonly loader: PayrollLoader, private readonly access: FinanceAccess, private readonly payroll: PayrollRepository, private readonly clock: Clock, private readonly mapper: FinanceMapper) {}
  async execute(c: Caller & { payrollId: string; advance?: number; bonus?: number }): Promise<PayrollView> {
    const { p, farm } = await this.loader.load(c.payrollId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Payroll);
    p.adjust({ advance: c.advance, bonus: c.bonus }, this.clock.now());
    await this.payroll.save(p);
    return this.mapper.payroll(p);
  }
}

@Injectable()
export class DeletePayrollUseCase {
  constructor(private readonly loader: PayrollLoader, private readonly access: FinanceAccess, private readonly payroll: PayrollRepository) {}
  async execute(c: Caller & { payrollId: string }): Promise<void> {
    const { p, farm } = await this.loader.load(c.payrollId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Payroll);
    p.assertDeletable();
    await this.payroll.delete(p);
  }
}

@Injectable()
export class ListPayrollUseCase {
  constructor(private readonly access: FinanceAccess, private readonly payroll: PayrollRepository, private readonly mapper: FinanceMapper) {}
  async execute(c: Caller & { farmId: string; month?: string; status?: string; memberUserId?: string; page: PageRequest }): Promise<Page<PayrollView>> {
    await this.access.owner(c.farmId, c.bearer);
    const r = await this.payroll.search({ farmId: c.farmId, month: c.month, status: c.status, memberUserId: c.memberUserId }, c.page);
    return { items: r.items.map((p) => this.mapper.payroll(p)), meta: r.meta };
  }
}
