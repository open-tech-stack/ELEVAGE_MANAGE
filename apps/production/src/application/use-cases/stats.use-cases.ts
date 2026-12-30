import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { BatchEventType } from '@elevage/contracts';
import { DAY_MS, dayOf, isoDay } from '../../domain/day';
import { BatchEventRepository, FinancePort, HealthPort, ProtocolApplicationRepository, StockRepository } from '../../domain/ports/ports';
import { PROTOCOLS } from '../../domain/protocols/protocols.data';
import { targetWeightG } from '../../domain/protocols/protocol-planner';
import { ProductionMapper } from '../mappers';
import { ProductionAccess } from '../services/production-access.service';
import { BatchStatsView, ProductionSummaryView } from '../views';
import type { Caller } from './caller';

const round = (n: number, d = 2): number => Math.round(n * 10 ** d) / 10 ** d;

/** Chiffres d'un lot : aliment distribué, croissance, effectif vivant et indice de consommation. */
@Injectable()
export class GetBatchStatsUseCase {
  constructor(private readonly access: ProductionAccess, private readonly events: BatchEventRepository, private readonly health: HealthPort, private readonly finance: FinancePort, private readonly applications: ProtocolApplicationRepository, private readonly clock: Clock) {}

  async execute(c: Caller & { farmId: string; batchId: string }): Promise<BatchStatsView> {
    const farm = await this.access.farm(c.farmId, c.bearer);
    const batch = await this.access.batch(farm, c.batchId, c.bearer);
    const [f, losses, applied, sales] = await Promise.all([this.events.figures(batch.id), this.health.lossesByBatch(farm.farmId, c.bearer), this.applications.find(batch.id), this.finance.soldByBatch(farm.farmId, c.bearer)]);
    const sold = sales.get(batch.id) ?? 0;
    const template = PROTOCOLS.find((t) => t.species === batch.species);
    const day = Math.max(1, Math.floor((dayOf(this.clock.now()).getTime() - batch.startedOn.getTime()) / DAY_MS) + 1);
    const declared = losses.get(batch.id) ?? null;
    const liveCount = declared === null ? null : Math.max(0, batch.initialCount + f.added - f.lost - declared - sold);
    const last = f.weighings.at(-1) ?? null;
    const target = template ? round(targetWeightG(template, day), 0) : null;
    let fcr: number | null = null;
    if (last && liveCount !== null && template) {
      const gain = (liveCount * last.avgWeightG) / 1000 - ((batch.initialCount + f.added) * template.curve[0].weightG) / 1000;
      if (gain > 0 && f.feedKg > 0) fcr = round(f.feedKg / gain);
    }
    return {
      batchId: batch.id, name: batch.name, startedOn: isoDay(batch.startedOn), dayOfCycle: day, initialCount: batch.initialCount, added: f.added, lost: f.lost, declaredLosses: declared, sold, liveCount,
      feedKg: f.feedKg, feedingsCount: f.feedingsCount, lastWeighing: last ? { on: isoDay(last.on), avgWeightG: last.avgWeightG } : null, weighings: f.weighings.map((w) => ({ on: isoDay(w.on), avgWeightG: w.avgWeightG })),
      targetWeightG: target, weightGapPercent: last && target ? round(((last.avgWeightG - target) / target) * 100, 1) : null, fcr,
      lastWater: f.lastWater ? { on: isoDay(f.lastWater.on), temp: f.lastWater.temp, ph: f.lastWater.ph, o2: f.lastWater.o2 } : null, protocolApplied: !!applied,
    };
  }
}

/** Vue d'ensemble de la ferme : articles bientôt en rupture et lots actifs. */
@Injectable()
export class GetProductionSummaryUseCase {
  constructor(private readonly access: ProductionAccess, private readonly stock: StockRepository, private readonly events: BatchEventRepository, private readonly mapper: ProductionMapper, private readonly clock: Clock) {}
  async execute(c: Caller & { farmId: string }): Promise<ProductionSummaryView> {
    const farm = await this.access.farm(c.farmId, c.bearer);
    const [items, batches] = await Promise.all([this.stock.listItems(farm.farmId), this.access.batches(farm, c.bearer)]);
    const today = dayOf(this.clock.now());
    const since = new Date(today.getTime() - 6 * DAY_MS);
    const active = batches.filter((b) => b.active);
    const rows = await Promise.all(active.map(async (b) => {
      const feed = await this.events.search({ farmId: farm.farmId, batchId: b.id, type: BatchEventType.Feeding, from: since }, { page: 1, pageSize: 100 });
      const w = await this.events.search({ farmId: farm.farmId, batchId: b.id, type: BatchEventType.Weighing }, { page: 1, pageSize: 1 });
      return { batchId: b.id, name: b.name, dayOfCycle: Math.max(1, Math.floor((today.getTime() - b.startedOn.getTime()) / DAY_MS) + 1), feedKg7Days: round(feed.items.reduce((s, e) => s + (e.snapshot.kg ?? 0), 0), 1), lastWeighingAvgG: w.items[0]?.snapshot.avgWeightG ?? null };
    }));
    return { stockAlerts: items.map((i) => this.mapper.stockItem(i)).filter((i) => i.low).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0)), activeBatches: rows };
  }
}
