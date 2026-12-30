import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { dayOf, isoDay } from '../../domain/day';
import { ExpenseRepository, PayrollRepository, SaleRepository } from '../../domain/ports/ports';
import { FinanceAccess } from '../services/finance-access.service';
import { BatchFinanceView, FinanceSummaryView } from '../views';
import type { Caller } from './expense.use-cases';

/** Bilan d'une période (par défaut le mois en cours) : ventes, dépenses, paie payée, résultat, et marge par lot. Seul le propriétaire le voit ; la plateforme ne lit pas ces chiffres. */
@Injectable()
export class GetFinanceSummaryUseCase {
  constructor(private readonly access: FinanceAccess, private readonly expenses: ExpenseRepository, private readonly sales: SaleRepository, private readonly payroll: PayrollRepository, private readonly clock: Clock) {}

  async execute(c: Caller & { farmId: string; from?: Date; to?: Date }): Promise<FinanceSummaryView> {
    const farm = await this.access.owner(c.farmId, c.bearer);
    const today = dayOf(this.clock.now());
    const from = c.from ?? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)); const to = c.to ?? today;
    const period = { from, to };
    const [exp, sal, paid, batches] = await Promise.all([this.expenses.totals(c.farmId, period), this.sales.totals(c.farmId, period), this.payroll.paidTotal(c.farmId, period), this.access.batches(farm, c.bearer)]);
    const expenses = exp.byCategory.reduce((n, x) => n + x.total, 0);
    const names = new Map(batches.map((b) => [b.id, b.name]));
    const ids = new Set<string | null>([...exp.byBatch.map((b) => b.batchId), ...sal.byBatch.map((b) => b.batchId)]);
    const byBatch: BatchFinanceView[] = [...ids].map((id) => {
      const revenue = sal.byBatch.find((b) => b.batchId === id)?.total ?? 0; const cost = exp.byBatch.find((b) => b.batchId === id)?.total ?? 0;
      return { batchId: id, name: id ? (names.get(id) ?? 'Lot supprimé') : 'Sans lot', revenue, expenses: cost, margin: revenue - cost };
    }).sort((a, b) => b.revenue - a.revenue);
    return {
      period: { from: isoDay(from), to: isoDay(to) }, revenue: sal.total, salesCount: sal.count, expenses, payrollPaid: paid, totalCosts: expenses + paid, profit: sal.total - expenses - paid,
      expensesByCategory: exp.byCategory.sort((a, b) => b.total - a.total), byBatch,
    };
  }
}

/** Animaux vendus par lot : seulement des quantités, jamais de montants. Tout membre de la ferme peut les lire, car l'effectif vivant en dépend. */
@Injectable()
export class GetSoldAnimalsUseCase {
  constructor(private readonly access: FinanceAccess, private readonly sales: SaleRepository) {}
  async execute(c: Caller & { farmId: string }): Promise<{ batches: Array<{ batchId: string; sold: number }> }> {
    await this.access.member(c.farmId, c.bearer);
    return { batches: (await this.sales.soldAnimalsByBatch(c.farmId)).map((r) => ({ batchId: r.batchId, sold: r.quantity })) };
  }
}
