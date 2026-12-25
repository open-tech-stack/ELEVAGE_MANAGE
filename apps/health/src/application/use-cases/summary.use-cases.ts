import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { addDays, dayOf, isoDay, DAY_MS } from '../../domain/day';
import { CareRepository, IncidentRepository, MortalityRepository } from '../../domain/ports/ports';
import { HealthAccess } from '../services/health-access.service';
import { BatchHealthView, FollowUpView, HealthSummaryView, WithdrawalView } from '../views';
import type { Caller } from './incident.use-cases';

const daysBetween = (from: Date, to: Date): number => Math.round((to.getTime() - from.getTime()) / DAY_MS);

/** Soins dont le délai d'attente court encore : ce qu'il ne faut ni vendre ni abattre avant la date indiquée. */
@Injectable()
export class ListWithdrawalsUseCase {
  constructor(private readonly access: HealthAccess, private readonly care: CareRepository, private readonly clock: Clock) {}
  async execute(c: Caller & { farmId: string }): Promise<WithdrawalView[]> {
    await this.access.farm(c.farmId, c.bearer);
    const today = dayOf(this.clock.now());
    return (await this.care.activeWithdrawals(c.farmId, today)).map((x) => {
      const s = x.snapshot;
      return { careId: s.id, batchId: s.batchId, productName: s.productName, administeredOn: isoDay(s.administeredOn), withdrawalEndsOn: isoDay(s.withdrawalEndsOn!), daysLeft: daysBetween(today, s.withdrawalEndsOn!) };
    });
  }
}

/** Rappels de soins (vaccins) en retard ou à venir dans les 14 jours. */
@Injectable()
export class ListFollowUpsUseCase {
  constructor(private readonly access: HealthAccess, private readonly care: CareRepository, private readonly clock: Clock) {}
  async execute(c: Caller & { farmId: string; withinDays?: number }): Promise<FollowUpView[]> {
    await this.access.farm(c.farmId, c.bearer);
    const today = dayOf(this.clock.now());
    return (await this.care.followUpsDue(c.farmId, addDays(today, c.withinDays ?? 14))).map((x) => {
      const s = x.snapshot; const left = daysBetween(today, s.nextDueOn!);
      return { careId: s.id, batchId: s.batchId, kind: s.kind, productName: s.productName, nextDueOn: isoDay(s.nextDueOn!), daysLeft: left, overdue: left < 0 };
    });
  }
}

@Injectable()
export class GetHealthSummaryUseCase {
  constructor(private readonly access: HealthAccess, private readonly incidents: IncidentRepository, private readonly mortalities: MortalityRepository, private readonly care: CareRepository, private readonly clock: Clock) {}

  async execute(c: Caller & { farmId: string }): Promise<HealthSummaryView> {
    const farm = await this.access.farm(c.farmId, c.bearer);
    const today = dayOf(this.clock.now());
    const [open, losses, withdrawals, followUps, batches] = await Promise.all([
      this.incidents.countOpen(c.farmId), this.mortalities.lossesByBatch(c.farmId, addDays(today, -6)), this.care.activeWithdrawals(c.farmId, today),
      this.care.followUpsDue(c.farmId, addDays(today, 14)), this.access.batches(farm, c.bearer),
    ]);
    const byBatch = new Map(losses.map((l) => [l.batchId, l]));
    const views: BatchHealthView[] = batches.filter((b) => b.active).map((b) => {
      const l = byBatch.get(b.id); const total = l?.total ?? 0;
      return { batchId: b.id, name: b.name, initialCount: b.initialCount, totalLosses: total, lossRatePercent: b.initialCount ? Math.round((total / b.initialCount) * 1000) / 10 : 0, lossesLast7Days: l?.since ?? 0, remaining: Math.max(0, b.initialCount - total) };
    });
    const overdue = followUps.filter((f) => f.snapshot.nextDueOn!.getTime() < today.getTime()).length;
    return {
      openIncidents: open.open, openHighSeverityIncidents: open.openHigh, lossesLast7Days: views.reduce((n, b) => n + b.lossesLast7Days, 0), activeWithdrawals: withdrawals.length,
      followUps: { overdue, next14Days: followUps.length - overdue }, batches: views,
    };
  }
}
