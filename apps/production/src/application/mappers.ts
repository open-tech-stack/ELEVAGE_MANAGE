import { Injectable } from '@nestjs/common';
import type { BatchEvent } from '../domain/batch-event.entity';
import { isoDay } from '../domain/day';
import type { StockMoveRecord } from '../domain/ports/ports';
import type { StockItem } from '../domain/stock-item.entity';
import { BatchEventView, StockItemView, StockMoveView } from './views';

/** Alerte de stock : moins de 7 jours de réserve au rythme estimé. */
export const LOW_STOCK_DAYS = 7;

@Injectable()
export class ProductionMapper {
  batchEvent(e: BatchEvent): BatchEventView {
    const s = e.snapshot;
    return {
      id: s.id, farmId: s.farmId, batchId: s.batchId, type: s.type, count: s.count, kg: s.kg, avgWeightG: s.avgWeightG, sampleSize: s.sampleSize, temp: s.temp, ph: s.ph, o2: s.o2,
      stockItemId: s.stockItemId, note: s.note, occurredOn: isoDay(s.occurredOn), occurredAt: s.occurredAt, recordedBy: s.recordedBy, createdAt: s.createdAt.toISOString(),
    };
  }
  stockItem(i: StockItem): StockItemView {
    const s = i.snapshot; const daysLeft = i.daysLeft();
    return { id: s.id, farmId: s.farmId, species: s.species, name: s.name, unit: s.unit, qty: s.qty, dailyUse: s.dailyUse, unitCost: s.unitCost, daysLeft, low: daysLeft !== null && daysLeft < LOW_STOCK_DAYS, createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString() };
  }
  stockMove(m: StockMoveRecord): StockMoveView {
    return { id: m.id, itemId: m.itemId, farmId: m.farmId, kind: m.kind, delta: m.delta, label: m.label, occurredOn: isoDay(m.occurredOn), batchEventId: m.batchEventId, recordedBy: m.recordedBy, createdAt: m.createdAt.toISOString() };
  }
}
