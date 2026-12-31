import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeFarms, createAnalyticsApp, event } from './helpers';
import { EventsConsumer } from '../src/infrastructure/consumers/events.consumer';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const V = '/api/v1';
type Role = 'NONE' | 'SUPPORT' | 'CONTENT' | 'SUPER_ADMIN' | 'FINANCE';
const today = new Date(); const ago = (d: number) => new Date(today.getTime() - d * 86_400_000); const day = (d: Date) => d.toISOString().slice(0, 10);

describe('Service analytics (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication; let prisma: PrismaService; let consumer: EventsConsumer; let farms: FakeFarms; let tokenFor: (id: string, role?: Role) => string;
  const owner = randomUUID(); const supervisor = randomUUID(); const agent = randomUUID(); const support = randomUUID(); const finance = randomUUID(); const editor = randomUUID(); const stranger = randomUUID();
  const api = () => request(app.getHttpServer());
  const as = (id: string, role: Role = 'NONE') => ({ Authorization: `Bearer ${tokenFor(id, role)}` });
  let farm: string;

  beforeAll(async () => { ({ app, prisma, consumer, farms, tokenFor } = await createAnalyticsApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "analytics"."audit_entries", "analytics"."daily_counts", "analytics"."farm_daily_counts"');
    farms.farms.clear();
    farm = farms.add(owner, { [supervisor]: 'SUPERVISOR', [agent]: 'AGENT' });
  });

  const feed = async () => {
    await consumer.handle(event('auth.user.registered', null, owner, { userId: owner }));
    await consumer.handle(event('farms.farm.created', farm, owner, { farmId: farm, name: 'Ferme du Nord' }));
    await consumer.handle(event('farms.batch.started', farm, owner, { farmId: farm, batchId: randomUUID() }));
    for (let i = 0; i < 4; i++) await consumer.handle(event('tasks.task.created', farm, owner, { farmId: farm, taskId: randomUUID() }));
    for (let i = 0; i < 3; i++) await consumer.handle(event('tasks.task.completed', farm, agent, { farmId: farm, taskId: randomUUID() }));
    await consumer.handle(event('health.incident.reported', farm, agent, { farmId: farm, incidentId: randomUUID() }));
    await consumer.handle(event('health.mortality.recorded', farm, supervisor, { farmId: farm, count: 2 }));
    await consumer.handle(event('finance.sale.recorded', farm, owner, { farmId: farm, saleId: randomUUID() }));
    await consumer.handle(event('billing.payment.verified', null, support, { paymentId: randomUUID(), ownerId: owner }));
  };

  describe('enregistrement', () => {
    it('garde seulement les identifiants et compte un événement livré deux fois une seule fois', async () => {
      const e = event('farms.farm.created', farm, owner, { farmId: farm, name: 'Ferme secrète', amount: 5000, note: 'texte libre' });
      await consumer.handle(e); await consumer.handle(e);
      const log = (await api().get(`${V}/analytics/audit`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(log.items).toHaveLength(1);
      expect(log.items[0]).toMatchObject({ type: 'farms.farm.created', actorId: owner, farmId: farm, refs: { farmId: farm } });
      expect(JSON.stringify(log)).not.toMatch(/secrète|5000|texte libre/);
      const daily = (await api().get(`${V}/analytics/usage/daily?type=farms.farm.created`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(daily.days.at(-1)).toMatchObject({ day: day(today), total: 1 });
    });
    it('ne plante pas sur un événement sans acteur ni ferme ou aux identifiants douteux', async () => {
      await consumer.handle(event('auth.user.registered', null, null, { userId: 'pas-un-uuid' }));
      const log = (await api().get(`${V}/analytics/audit`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(log.items[0]).toMatchObject({ actorId: null, farmId: null, refs: {} });
    });
  });

  describe('plateforme (Open Numeric)', () => {
    it('donne les indicateurs, sans les finances des fermes', async () => {
      await feed();
      const o = (await api().get(`${V}/analytics/overview`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(o.kpis).toMatchObject({ registrations: 1, farmsCreated: 1, batchesStarted: 1, tasksCreated: 4, tasksCompleted: 3, incidentsReported: 1, paymentsVerified: 1, guidesPublished: 0 });
      expect(o.activeUsers).toBe(4);
      expect(o.period.to).toBe(day(today));
      expect(o.totals.some((t: { type: string }) => t.type.startsWith('finance.'))).toBe(false);
      await api().get(`${V}/analytics/usage/daily?type=finance.sale.recorded`).set(as(support, 'SUPPORT')).expect(200).then((r) => expect(r.body.days.every((d: { total: number }) => d.total === 0)).toBe(true));
      const log = (await api().get(`${V}/analytics/audit?type=finance.sale.recorded`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(log.items).toHaveLength(0);
    });
    it('est réservée au personnel Open Numeric', async () => {
      await api().get(`${V}/analytics/overview`).expect(401);
      await api().get(`${V}/analytics/overview`).set(as(owner)).expect(403);
      await api().get(`${V}/analytics/overview`).set(as(finance, 'FINANCE')).expect(200);
      await api().get(`${V}/analytics/overview`).set(as(editor, 'CONTENT')).expect(200);
      await api().get(`${V}/analytics/usage/daily`).set(as(owner)).expect(403);
      await api().get(`${V}/analytics/audit`).set(as(finance, 'FINANCE')).expect(403);
      await api().get(`${V}/analytics/audit`).set(as(editor, 'CONTENT')).expect(403);
    });
    it('donne un élément par jour, jours vides compris, et respecte la période', async () => {
      await consumer.handle(event('tasks.task.created', farm, owner, { farmId: farm }, ago(2)));
      await consumer.handle(event('tasks.task.created', farm, owner, { farmId: farm }, ago(2)));
      await consumer.handle(event('tasks.task.created', farm, owner, { farmId: farm }, ago(40)));
      const d = (await api().get(`${V}/analytics/usage/daily?from=${day(ago(3))}&to=${day(today)}`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(d.days.map((x: { day: string }) => x.day)).toEqual([day(ago(3)), day(ago(2)), day(ago(1)), day(today)]);
      expect(d.days.map((x: { total: number }) => x.total)).toEqual([0, 2, 0, 0]);
      expect(d.days[1].counts).toEqual({ 'tasks.task.created': 2 });
      const o = (await api().get(`${V}/analytics/overview`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(o.kpis.tasksCreated).toBe(2);
      expect((await api().get(`${V}/analytics/overview?from=${day(ago(60))}`).set(as(support, 'SUPPORT')).expect(200)).body.kpis.tasksCreated).toBe(3);
    });
    it('refuse les périodes invalides', async () => {
      await api().get(`${V}/analytics/overview?from=hier`).set(as(support, 'SUPPORT')).expect(400);
      await api().get(`${V}/analytics/overview?from=2026-12-31&to=2026-12-01`).set(as(support, 'SUPPORT')).expect(400);
      const r = await api().get(`${V}/analytics/overview?from=2024-01-01&to=2026-01-01`).set(as(support, 'SUPPORT')).expect(400);
      expect(r.body.code).toBe('INVALID_PERIOD');
      await api().get(`${V}/analytics/overview?from=2026-02-30&to=2026-03-01`).set(as(support, 'SUPPORT')).expect(400);
    });
    it('filtre et pagine le journal d\u2019audit', async () => {
      await feed();
      const byActor = (await api().get(`${V}/analytics/audit?actorId=${agent}`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(byActor.items).toHaveLength(4);
      const byFarm = (await api().get(`${V}/analytics/audit?farmId=${farm}&page=2&pageSize=3`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(byFarm.meta).toMatchObject({ page: 2, pageSize: 3, total: 11, totalPages: 4 }); expect(byFarm.items).toHaveLength(3);
      expect((await api().get(`${V}/analytics/audit?type=tasks.task.completed&from=${day(ago(1))}&to=${day(today)}`).set(as(support, 'SUPPORT')).expect(200)).body.items).toHaveLength(3);
      await api().get(`${V}/analytics/audit?actorId=pas-un-uuid`).set(as(support, 'SUPPORT')).expect(400);
    });
  });

  describe('journal d\u2019audit d\u2019une ferme', () => {
    it('est lisible par le propriétaire seulement, limité à sa ferme', async () => {
      await feed();
      const a = (await api().get(`${V}/analytics/farms/${farm}/audit`).set(as(owner)).expect(200)).body;
      expect(a.items.length).toBeGreaterThan(0);
      expect(a.items.every((x: { farmId: string }) => x.farmId === farm)).toBe(true);
      expect(a.items.some((x: { type: string }) => x.type === 'finance.sale.recorded')).toBe(true);
      expect((await api().get(`${V}/analytics/farms/${farm}/audit`).set(as(supervisor)).expect(403)).body.code).toBe('ANALYTICS_NOT_ALLOWED');
      await api().get(`${V}/analytics/farms/${farm}/audit`).set(as(agent)).expect(403);
      await api().get(`${V}/analytics/farms/${farm}/audit`).set(as(stranger)).expect(404);
    });
  });

  describe('activité d\u2019une ferme', () => {
    it('donne la progression au propriétaire, finances comprises', async () => {
      await feed();
      const a = (await api().get(`${V}/analytics/farms/${farm}/activity`).set(as(owner)).expect(200)).body;
      expect(a.farmId).toBe(farm);
      expect(a.progress).toMatchObject({ tasksCreated: 4, tasksCompleted: 3, completionRate: 75, incidentsReported: 1, incidentsResolved: 0, mortalityEntries: 1, batchesStarted: 1 });
      expect(a.totals.some((t: { type: string }) => t.type === 'finance.sale.recorded')).toBe(true);
      expect(a.daily).toHaveLength(30);
    });
    it('cache les finances au superviseur et refuse l\u2019agent et l\u2019étranger', async () => {
      await feed();
      const a = (await api().get(`${V}/analytics/farms/${farm}/activity`).set(as(supervisor)).expect(200)).body;
      expect(a.totals.some((t: { type: string }) => t.type.startsWith('finance.'))).toBe(false);
      expect(a.progress.tasksCompleted).toBe(3);
      expect((await api().get(`${V}/analytics/farms/${farm}/activity`).set(as(agent)).expect(403)).body.code).toBe('ANALYTICS_NOT_ALLOWED');
      expect((await api().get(`${V}/analytics/farms/${farm}/activity`).set(as(stranger)).expect(404)).body.code).toBe('FARM_NOT_FOUND');
      await api().get(`${V}/analytics/farms/pas-un-uuid/activity`).set(as(owner)).expect(400);
      await api().get(`${V}/analytics/farms/${farm}/activity`).expect(401);
    });
    it('n\u2019invente pas de taux quand il n\u2019y a aucune tâche et sépare les fermes', async () => {
      await feed();
      const other = farms.add(owner);
      const a = (await api().get(`${V}/analytics/farms/${other}/activity`).set(as(owner)).expect(200)).body;
      expect(a.progress.completionRate).toBeNull(); expect(a.progress.tasksCreated).toBe(0); expect(a.totals).toEqual([]);
    });
  });
});
