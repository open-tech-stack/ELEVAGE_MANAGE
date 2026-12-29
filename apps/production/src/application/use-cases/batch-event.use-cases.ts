import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator, ValidationError } from '@elevage/common';
import { BatchEventType, ProductionEvents, StockMoveKind, type Page } from '@elevage/contracts';
import { BatchEvent } from '../../domain/batch-event.entity';
import { dayOf } from '../../domain/day';
import { BatchEventNotFoundError, ProductionNotAllowedError, StockItemNotFoundError } from '../../domain/errors';
import { BatchEventRepository, PageRequest, StockMovePlan, StockRepository } from '../../domain/ports/ports';
import { LOW_STOCK_DAYS, ProductionMapper } from '../mappers';
import { ProductionAccess } from '../services/production-access.service';
import { BatchEventView } from '../views';
import type { Caller } from './caller';

export interface RecordBatchEventInput extends Caller {
  farmId: string; batchId: string; type: BatchEventType; occurredOn?: Date; occurredAt?: string; count?: number; kg?: number; avgWeightG?: number; sampleSize?: number; temp?: number; ph?: number; o2?: number; stockItemId?: string; note?: string | null;
}

/** Enregistre une ligne du journal. Distribution, pesée, eau et note : tout membre. Ajout ou perte d'animaux : propriétaire et superviseurs. */
@Injectable()
export class RecordBatchEventUseCase {
  constructor(private readonly access: ProductionAccess, private readonly events: BatchEventRepository, private readonly stock: StockRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: ProductionMapper) {}

  async execute(c: RecordBatchEventInput): Promise<BatchEventView> {
    const farm = await this.access.farm(c.farmId, c.bearer);
    if ((c.type === BatchEventType.Add || c.type === BatchEventType.Loss) && farm.myRole === 'AGENT') throw new ProductionNotAllowedError();
    await this.access.writable(farm.ownerId);
    const batch = await this.access.batch(farm, c.batchId, c.bearer, { active: true });
    const now = this.clock.now();
    const id = this.ids.next();
    const occurredOn = c.occurredOn ?? dayOf(now);
    let plan: StockMovePlan | undefined;
    if (c.stockItemId && c.type !== BatchEventType.Feeding) throw new ValidationError('Le stock ne se débite que pour une distribution d\u2019aliment');
    if (c.stockItemId) {
      const item = await this.stock.findItem(c.stockItemId);
      if (!item || item.snapshot.farmId !== farm.farmId) throw new StockItemNotFoundError();
      if (item.snapshot.unit.toLowerCase() !== 'kg') throw new ValidationError('L\u2019article de stock doit être compté en kg pour être débité d\u2019une distribution');
      const kg = c.kg ?? 0;
      const remainingDays = item.snapshot.dailyUse > 0 ? (item.snapshot.qty - kg) / item.snapshot.dailyUse : null;
      plan = {
        id: this.ids.next(), itemId: item.id, farmId: farm.farmId, kind: StockMoveKind.Use, delta: -kg, label: `Distribution — ${batch.name}`, occurredOn, batchEventId: id, recordedBy: c.userId,
        facts: remainingDays !== null && remainingDays < LOW_STOCK_DAYS ? [{ type: ProductionEvents.StockLow, payload: { farmId: farm.farmId, ownerId: farm.ownerId, itemId: item.id, name: item.snapshot.name, qtyAfter: Math.max(0, item.snapshot.qty - kg), unit: item.snapshot.unit, daysLeft: Math.max(0, Math.floor(remainingDays)) }, actorId: c.userId }] : undefined,
      };
    }
    const event = BatchEvent.create({ id, farmId: farm.farmId, ownerId: farm.ownerId, batchId: batch.id, type: c.type, count: c.count, kg: c.kg, avgWeightG: c.avgWeightG, sampleSize: c.sampleSize, temp: c.temp, ph: c.ph, o2: c.o2, stockItemId: c.stockItemId, note: c.note, occurredOn, occurredAt: c.occurredAt, recordedBy: c.userId, now }, batch);
    await this.events.save(event, plan);
    return this.mapper.batchEvent(event);
  }
}

@Injectable()
export class ListBatchEventsUseCase {
  constructor(private readonly access: ProductionAccess, private readonly events: BatchEventRepository, private readonly mapper: ProductionMapper) {}
  async execute(c: Caller & { farmId: string; batchId?: string; type?: string; from?: Date; to?: Date; page: PageRequest }): Promise<Page<BatchEventView>> {
    await this.access.farm(c.farmId, c.bearer);
    const r = await this.events.search({ farmId: c.farmId, batchId: c.batchId, type: c.type, from: c.from, to: c.to }, c.page);
    return { items: r.items.map((e) => this.mapper.batchEvent(e)), meta: r.meta };
  }
}

/** Supprimer une ligne : propriétaire ou superviseur. Une distribution débitée du stock est recréditée. */
@Injectable()
export class DeleteBatchEventUseCase {
  constructor(private readonly access: ProductionAccess, private readonly events: BatchEventRepository, private readonly stock: StockRepository, private readonly ids: IdGenerator, private readonly clock: Clock) {}
  async execute(c: Caller & { eventId: string }): Promise<void> {
    const e = await this.events.find(c.eventId);
    if (!e) throw new BatchEventNotFoundError();
    const s = e.snapshot;
    const farm = await this.access.farmOf(s.farmId, c.bearer, () => new BatchEventNotFoundError());
    if (farm.myRole === 'AGENT') throw new ProductionNotAllowedError();
    await this.access.writable(farm.ownerId);
    let restock: StockMovePlan | undefined;
    if (s.stockItemId && s.kg && (await this.stock.findItem(s.stockItemId))) {
      restock = { id: this.ids.next(), itemId: s.stockItemId, farmId: s.farmId, kind: StockMoveKind.Adjust, delta: s.kg, label: 'Distribution annulée', occurredOn: dayOf(this.clock.now()), batchEventId: null, recordedBy: c.userId };
    }
    e.markDeleted(c.userId);
    await this.events.delete(e, restock);
  }
}
