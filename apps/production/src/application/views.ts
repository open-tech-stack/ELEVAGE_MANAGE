import type { BatchEventType, StockMoveKind } from '@elevage/contracts';

export interface BatchEventView {
  id: string; farmId: string; batchId: string; type: BatchEventType; count: number | null; kg: number | null; avgWeightG: number | null; sampleSize: number | null;
  temp: number | null; ph: number | null; o2: number | null; stockItemId: string | null; note: string | null; occurredOn: string; occurredAt: string; recordedBy: string; createdAt: string;
}
export interface StockItemView { id: string; farmId: string; species: string; name: string; unit: string; qty: number; dailyUse: number; unitCost: number; /** Jours restants au rythme estimé ; null si la consommation n'est pas renseignée. */ daysLeft: number | null; low: boolean; createdAt: string; updatedAt: string }
export interface StockMoveView { id: string; itemId: string; farmId: string; kind: StockMoveKind; delta: number; label: string; occurredOn: string; batchEventId: string | null; recordedBy: string; createdAt: string }
export interface BatchStatsView {
  batchId: string; name: string; startedOn: string; dayOfCycle: number; initialCount: number; added: number; lost: number; declaredLosses: number | null; sold: number; liveCount: number | null;
  feedKg: number; feedingsCount: number; lastWeighing: { on: string; avgWeightG: number } | null; weighings: Array<{ on: string; avgWeightG: number }>;
  targetWeightG: number | null; weightGapPercent: number | null; /** Indice de consommation : kg d'aliment par kg de poids gagné ; null tant qu'il manque une pesée ou le suivi des pertes. */ fcr: number | null;
  lastWater: { on: string; temp: number | null; ph: number | null; o2: number | null } | null; protocolApplied: boolean;
}
export interface ProductionSummaryView { stockAlerts: StockItemView[]; activeBatches: Array<{ batchId: string; name: string; dayOfCycle: number; feedKg7Days: number; lastWeighingAvgG: number | null }>; }
