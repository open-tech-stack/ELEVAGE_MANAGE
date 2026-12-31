import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { PlatformKpi, PlatformKpiName, type Page } from '@elevage/contracts';
import { OWNER_ONLY_PREFIXES, PLATFORM_HIDDEN_PREFIXES } from '../../domain/activity';
import { AnalyticsNotAllowedError, InvalidPeriodError } from '../../domain/errors';
import { ActivityRepository, AuditFilter, AuditRow, DayTypeCount, FarmPort, PageRequest, Period, TypeCount } from '../../domain/ports/ports';

const DAY = 86_400_000;
const MAX_DAYS = 366;
const parseDay = (s: string): Date => new Date(`${s}T00:00:00.000Z`);
const iso = (d: Date): string => d.toISOString().slice(0, 10);

/** Période en jours entiers (UTC) : 30 derniers jours par défaut, 366 jours au plus. */
export function resolvePeriod(now: Date, from?: string, to?: string): Period {
  const end = to ? parseDay(to) : parseDay(iso(now));
  const start = from ? parseDay(from) : new Date(end.getTime() - 29 * DAY);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new InvalidPeriodError('Dates invalides (format AAAA-MM-JJ)');
  if (start > end) throw new InvalidPeriodError('« from » doit précéder « to »');
  if ((end.getTime() - start.getTime()) / DAY + 1 > MAX_DAYS) throw new InvalidPeriodError(`La période ne peut pas dépasser ${MAX_DAYS} jours`);
  return { from: start, to: end };
}
const countOf = (rows: TypeCount[], types: readonly string[]): number => rows.filter((r) => types.includes(r.type)).reduce((n, r) => n + r.count, 0);
const periodView = (p: Period) => ({ from: iso(p.from), to: iso(p.to) });

export interface OverviewView { period: { from: string; to: string }; activeUsers: number; kpis: Record<PlatformKpiName, number>; totals: TypeCount[] }

@Injectable()
export class PlatformOverviewUseCase {
  constructor(private readonly repo: ActivityRepository, private readonly clock: Clock) {}
  async execute(c: { from?: string; to?: string }): Promise<OverviewView> {
    const period = resolvePeriod(this.clock.now(), c.from, c.to);
    const [totals, activeUsers] = await Promise.all([this.repo.totals({ ...period, excludePrefixes: PLATFORM_HIDDEN_PREFIXES }), this.repo.activeActors(period, PLATFORM_HIDDEN_PREFIXES)]);
    const kpis = Object.fromEntries(Object.entries(PlatformKpi).map(([k, types]) => [k, countOf(totals, types)])) as Record<PlatformKpiName, number>;
    return { period: periodView(period), activeUsers, kpis, totals };
  }
}

export interface DailyView { period: { from: string; to: string }; type: string | null; days: Array<{ day: string; total: number; counts: Record<string, number> }> }
const fold = (period: Period, type: string | null, rows: DayTypeCount[]): DailyView => {
  const byDay = new Map<string, Record<string, number>>();
  for (let t = period.from.getTime(); t <= period.to.getTime(); t += DAY) byDay.set(iso(new Date(t)), {});
  for (const r of rows) { const d = byDay.get(r.day); if (d) d[r.type] = r.count; }
  return { period: periodView(period), type, days: [...byDay].map(([day, counts]) => ({ day, total: Object.values(counts).reduce((a, b) => a + b, 0), counts })) };
};

@Injectable()
export class PlatformDailyUseCase {
  constructor(private readonly repo: ActivityRepository, private readonly clock: Clock) {}
  async execute(c: { from?: string; to?: string; type?: string }): Promise<DailyView> {
    const period = resolvePeriod(this.clock.now(), c.from, c.to);
    const rows = c.type && PLATFORM_HIDDEN_PREFIXES.some((p) => c.type!.startsWith(p)) ? [] : await this.repo.daily({ ...period, type: c.type, excludePrefixes: PLATFORM_HIDDEN_PREFIXES });
    return fold(period, c.type ?? null, rows);
  }
}

@Injectable()
export class AuditUseCase {
  constructor(private readonly repo: ActivityRepository) {}
  execute(c: { type?: string; actorId?: string; farmId?: string; from?: string; to?: string; page: PageRequest }): Promise<Page<AuditRow>> {
    const f: AuditFilter = { type: c.type, actorId: c.actorId, farmId: c.farmId, from: c.from ? parseDay(c.from) : undefined, to: c.to ? parseDay(c.to) : undefined, excludePrefixes: PLATFORM_HIDDEN_PREFIXES };
    if ((f.from && Number.isNaN(f.from.getTime())) || (f.to && Number.isNaN(f.to.getTime()))) throw new InvalidPeriodError('Dates invalides (format AAAA-MM-JJ)');
    return this.repo.searchAudit(f, c.page);
  }
}

export interface FarmActivityView {
  farmId: string; period: { from: string; to: string };
  progress: { tasksCreated: number; tasksCompleted: number; completionRate: number | null; incidentsReported: number; incidentsResolved: number; mortalityEntries: number; careRecorded: number; batchesStarted: number; batchesClosed: number };
  totals: TypeCount[]; daily: DailyView['days'];
}

/** Activité d'une ferme : propriétaire et superviseurs seulement ; les opérations financières ne sont comptées que pour le propriétaire. */
@Injectable()
export class FarmActivityUseCase {
  constructor(private readonly repo: ActivityRepository, private readonly farms: FarmPort, private readonly clock: Clock) {}
  async execute(c: { farmId: string; bearer: string; from?: string; to?: string }): Promise<FarmActivityView> {
    const access = await this.farms.access(c.farmId, c.bearer);
    if (access.myRole === 'AGENT') throw new AnalyticsNotAllowedError();
    const period = resolvePeriod(this.clock.now(), c.from, c.to);
    const excludePrefixes = access.myRole === 'OWNER' ? [] : OWNER_ONLY_PREFIXES;
    const q = { ...period, farmId: c.farmId, excludePrefixes };
    const [totals, rows] = await Promise.all([this.repo.totals(q), this.repo.daily(q)]);
    const n = (t: string) => countOf(totals, [t]);
    const created = n('tasks.task.created'); const done = n('tasks.task.completed');
    return {
      farmId: c.farmId, period: periodView(period),
      progress: {
        tasksCreated: created, tasksCompleted: done, completionRate: created > 0 ? Math.round((Math.min(done, created) / created) * 100) : null,
        incidentsReported: n('health.incident.reported'), incidentsResolved: n('health.incident.resolved'), mortalityEntries: n('health.mortality.recorded'), careRecorded: n('health.care.recorded'),
        batchesStarted: n('farms.batch.started'), batchesClosed: n('farms.batch.closed'),
      },
      totals, daily: fold(period, null, rows).days,
    };
  }
}

/** Journal d'audit d'une ferme, pour son propriétaire : qui a fait quoi et quand. Identifiants seulement, jamais de montant ni de texte saisi. */
@Injectable()
export class FarmAuditUseCase {
  constructor(private readonly repo: ActivityRepository, private readonly farms: FarmPort) {}
  async execute(c: { farmId: string; bearer: string; type?: string; actorId?: string; from?: string; to?: string; page: PageRequest }): Promise<Page<AuditRow>> {
    const access = await this.farms.access(c.farmId, c.bearer);
    if (access.myRole !== 'OWNER') throw new AnalyticsNotAllowedError();
    const f: AuditFilter = { type: c.type, actorId: c.actorId, farmId: c.farmId, from: c.from ? parseDay(c.from) : undefined, to: c.to ? parseDay(c.to) : undefined, excludePrefixes: [] };
    if ((f.from && Number.isNaN(f.from.getTime())) || (f.to && Number.isNaN(f.to.getTime()))) throw new InvalidPeriodError('Dates invalides (format AAAA-MM-JJ)');
    return this.repo.searchAudit(f, c.page);
  }
}
