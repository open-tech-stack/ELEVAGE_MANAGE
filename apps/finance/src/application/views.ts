import type { ExpenseCategory, ExpenseStatus, PayrollStatus, SalaryPeriod, SaleKind } from '@elevage/contracts';

export interface ExpenseView { id: string; farmId: string; batchId: string | null; category: ExpenseCategory; label: string; amount: number; spentOn: string; note: string | null; recordedBy: string; status: ExpenseStatus; paid: number; validatedBy: string | null; createdAt: string }
export interface SaleView {
  id: string; farmId: string; batchId: string | null; kind: SaleKind; label: string; quantity: number; unitPrice: number; total: number; buyerName: string | null; soldOn: string; note: string | null; recordedBy: string; createdAt: string;
}
export interface WithdrawalWarning { code: 'WITHDRAWAL_ACTIVE'; batchId: string | null; productName: string; withdrawalEndsOn: string; daysLeft: number }
export interface SaleResultView { sale: SaleView; warnings: WithdrawalWarning[]; /** false : le service health n'a pas répondu, les délais d'attente n'ont pas pu être vérifiés. */ warningsChecked: boolean }
export interface PayrollView { id: string; farmId: string; memberUserId: string; memberName: string; month: string; amount: number; salary: number; advance: number; bonus: number; status: PayrollStatus; paidOn: string | null; note: string | null; createdAt: string }
export interface PayrollProposalView {
  month: string;
  lines: Array<{ userId: string; name: string; role: 'SUPERVISOR' | 'AGENT'; period: SalaryPeriod; rate: number; units: number; suggestedAmount: number; alreadyCreated: boolean }>;
  /** Ce que le calcul suppose pour les périodes non mensuelles : l'éleveur ajuste le montant réel. */
  assumptions: { weeklyUnits: number; dailyUnits: number };
}
export interface BatchFinanceView { batchId: string | null; name: string; revenue: number; expenses: number; margin: number }
export interface FinanceSummaryView {
  period: { from: string; to: string }; revenue: number; salesCount: number; expenses: number; payrollPaid: number; totalCosts: number; profit: number;
  expensesByCategory: Array<{ category: string; total: number }>; byBatch: BatchFinanceView[];
}
