export type ProtocolCategory = 'feeding' | 'water' | 'health' | 'cleaning' | 'weighing' | 'control' | 'sale' | 'other';
export interface ProtocolScheduleItem {
  key: string; day: number; time: string; title: string; description: string; category: ProtocolCategory;
  critical?: boolean; proof?: boolean; everyDays?: number; untilDay?: number; guideId?: string;
}
export interface ProtocolTemplate {
  code: string; species: 'BROILER' | 'CATFISH'; name: string; family: string; unit: string; tracking: string; cycleDays: number; targetWeightG: number; version: number; validatedBy: string | null;
  defaults: { initialCount: number; priceYoung: number; priceFeed: number; salePrice: number; mortalityPct: number; building: string };
  curve: { day: number; weightG: number }[];
  feeding: { fromDay: number; label: string; detail: string }[];
  schedule: ProtocolScheduleItem[];
  equipment: { icon: string; name: string; use: string; qty: string; price: number }[];
  zones: { name: string; detail: string; tone: 'main' | 'water' | 'store' | 'alert'; span: number }[];
  rules: string[];
  water?: { tempMin: number; tempMax: number; phMin: number; phMax: number; o2Min: number };
}
