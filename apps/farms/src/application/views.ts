import type { BatchStatus, MemberRole, SalaryPeriod, Species } from '@elevage/contracts';

export type FarmRole = 'OWNER' | MemberRole;

export interface FarmSettings { lateAfterHours: number; lowStockDays: number; mortalityAlertPct: number; supervisorSeesMargin: boolean }
export interface FarmView { id: string; ownerId: string; name: string; location: string | null; notes: string | null; myRole: FarmRole; suspended: boolean; suspendedReason: string | null; settings: FarmSettings; createdAt: string }
export interface FarmDetailView extends FarmView { counts: { members: number; activeBatches: number; closedBatches: number } }

export interface MemberView {
  id: string; farmId: string; userId: string; name: string; phone: string; role: MemberRole; scopeSpecies: Species[]; scopeBatchIds: string[]; active: boolean; createdAt: string;
  /** Présent seulement pour le propriétaire. */
  remuneration?: { amount: number; period: SalaryPeriod };
}
export interface AddedMemberView { member: MemberView; accountCreated: boolean; accessCode: string | null }

export interface BatchView { id: string; farmId: string; species: Species; name: string; initialCount: number; startedOn: string; status: BatchStatus; closedOn: string | null; ageDays: number; notes: string | null; building: string | null; saleDay: number | null; salePrice: number | null; priceFeed: number | null; priceYoung: number | null }

/** Ce que contient la ferme : sert à choisir les guides et conseils adaptés. */
export interface FarmContentProfile {
  farmId: string; species: Species[]; hasActiveBatches: boolean;
  batches: Array<{ id: string; species: Species; status: BatchStatus; ageDays: number }>;
}
