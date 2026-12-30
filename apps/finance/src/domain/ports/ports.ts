import type { Entitlements, FeatureKey, Page, SalaryPeriod } from '@elevage/contracts';
import type { Expense } from '../expense.entity';
import type { Payroll } from '../payroll.entity';
import type { Sale } from '../sale.entity';

export interface PageRequest { page: number; pageSize: number }
export interface Period { from: Date; to: Date }

export interface ExpenseFilter { farmId: string; status?: string; recordedBy?: string; category?: string; batchId?: string; from?: Date; to?: Date }
export interface CategoryTotal { category: string; total: number }
export abstract class ExpenseRepository {
  abstract find(id: string): Promise<Expense | null>;
  abstract search(f: ExpenseFilter, page: PageRequest): Promise<Page<Expense>>;
  abstract save(e: Expense): Promise<void>;
  abstract delete(e: Expense): Promise<void>;
  /** Totaux par catégorie et par lot (null : dépenses de la ferme sans lot) sur la période. */
  abstract totals(farmId: string, p: Period): Promise<{ byCategory: CategoryTotal[]; byBatch: Array<{ batchId: string | null; total: number }> }>;
  abstract deleteByFarm(farmId: string): Promise<number>;
  abstract detachBatch(batchId: string): Promise<number>;
}

export interface SaleFilter { farmId: string; kind?: string; batchId?: string; from?: Date; to?: Date }
export abstract class SaleRepository {
  abstract find(id: string): Promise<Sale | null>;
  abstract search(f: SaleFilter, page: PageRequest): Promise<Page<Sale>>;
  abstract save(s: Sale): Promise<void>;
  abstract delete(s: Sale): Promise<void>;
  /** Animaux vendus par lot (toutes périodes), sans aucun montant. */
  abstract soldAnimalsByBatch(farmId: string): Promise<Array<{ batchId: string; quantity: number }>>;
  abstract totals(farmId: string, p: Period): Promise<{ total: number; count: number; byBatch: Array<{ batchId: string | null; total: number }> }>;
  abstract deleteByFarm(farmId: string): Promise<number>;
  abstract detachBatch(batchId: string): Promise<number>;
}

export interface PayrollFilter { farmId: string; month?: string; status?: string; memberUserId?: string }
export abstract class PayrollRepository {
  abstract find(id: string): Promise<Payroll | null>;
  abstract search(f: PayrollFilter, page: PageRequest): Promise<Page<Payroll>>;
  /** Membres ayant déjà une ligne de paie ce mois-là. */
  abstract existingForMonth(farmId: string, month: string, userIds: string[]): Promise<Payroll[]>;
  /** Enregistre toutes les lignes ou aucune. */
  abstract saveAll(rows: Payroll[]): Promise<void>;
  abstract save(p: Payroll): Promise<void>;
  abstract delete(p: Payroll): Promise<void>;
  /** Paie payée sur la période (par date de paiement). */
  abstract paidTotal(farmId: string, p: Period): Promise<number>;
  abstract deleteByFarm(farmId: string): Promise<number>;
}

export type FarmRole = 'OWNER' | 'SUPERVISOR' | 'AGENT';
export interface FarmAccessInfo { farmId: string; ownerId: string; myRole: FarmRole }
export interface BatchInfo { id: string; name: string; initialCount: number; active: boolean }
export interface TeamMember { userId: string; name: string; role: 'SUPERVISOR' | 'AGENT'; active: boolean; remuneration: { amount: number; period: SalaryPeriod } | null }

export abstract class FarmPort {
  abstract access(farmId: string, bearer: string): Promise<FarmAccessInfo>;
  abstract batches(farmId: string, bearer: string): Promise<BatchInfo[]>;
  /** Équipe avec rémunérations : farms ne les montre qu'au propriétaire. */
  abstract members(farmId: string, bearer: string): Promise<TeamMember[]>;
}

export interface WithdrawalInfo { batchId: string | null; productName: string; withdrawalEndsOn: string; daysLeft: number }
/** Délais d'attente en cours, lus dans le service health. `available: false` si health ne répond pas : la vente n'est jamais bloquée. */
export abstract class WithdrawalPort { abstract active(farmId: string, bearer: string): Promise<{ available: boolean; items: WithdrawalInfo[] }> }

export abstract class EntitlementsPort { abstract get(ownerId: string): Promise<Entitlements> }
export type { FeatureKey };
