import type { CareKind, IncidentCategory, IncidentSeverity, IncidentStatus, MortalityCause } from '@elevage/contracts';

export interface IncidentView {
  id: string; farmId: string; batchId: string | null; category: IncidentCategory; severity: IncidentSeverity; status: IncidentStatus; title: string; description: string | null;
  affectedCount: number | null; observedOn: string; reportedBy: string; createdAt: string; resolvedOn: string | null; resolvedBy: string | null; resolutionNote: string | null; checklist: Array<{ label: string; done: boolean }>;
}
export interface IncidentCommentView { id: string; incidentId: string; farmId: string; authorId: string; text: string | null; photo: string | null; createdAt: string }
export interface MortalityView { id: string; farmId: string; batchId: string; count: number; cause: MortalityCause; occurredOn: string; note: string | null; incidentId: string | null; recordedBy: string; createdAt: string }
export interface CareView {
  id: string; farmId: string; batchId: string | null; incidentId: string | null; kind: CareKind; productName: string; administeredOn: string; withdrawalDays: number | null;
  withdrawalEndsOn: string | null; /** Délai d'attente non écoulé : ne pas vendre ni abattre avant cette date. */ withdrawalActive: boolean; nextDueOn: string | null; followUpOpen: boolean;
  note: string | null; recordedBy: string; createdAt: string;
}
export interface WithdrawalView { careId: string; batchId: string | null; productName: string; administeredOn: string; withdrawalEndsOn: string; daysLeft: number }
export interface FollowUpView { careId: string; batchId: string | null; kind: CareKind; productName: string; nextDueOn: string; daysLeft: number; overdue: boolean }
export interface BatchHealthView { batchId: string; name: string; initialCount: number; totalLosses: number; lossRatePercent: number; lossesLast7Days: number; remaining: number }
export interface HealthSummaryView {
  openIncidents: number; openHighSeverityIncidents: number; lossesLast7Days: number; activeWithdrawals: number; followUps: { overdue: number; next14Days: number }; batches: BatchHealthView[];
}
