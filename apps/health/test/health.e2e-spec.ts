import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FarmEvents } from '@elevage/contracts';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { FakeEntitlements, FakeFarms, createHealthApp } from './helpers';

const V = '/api/v1';
const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('Service health (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication; let prisma: PrismaService; let ent: FakeEntitlements; let farms: FakeFarms; let tokenFor: (id: string, plat?: string) => string; let consumer: Awaited<ReturnType<typeof createHealthApp>>['consumer'];
  const owner = randomUUID(); const sup = randomUUID(); const agent = randomUUID(); const stranger = randomUUID();
  const batch = randomUUID(); const closed = randomUUID();
  let farm: string;
  const api = () => request(app.getHttpServer());
  const as = (id: string) => ({ Authorization: `Bearer ${tokenFor(id)}` });
  const incident = (over: Record<string, unknown> = {}, id = owner) => api().post(`${V}/health/incidents`).set(as(id)).send({ farmId: farm, category: 'SYMPTOM', severity: 'MEDIUM', title: 'Poulets qui toussent', ...over });
  const loss = (over: Record<string, unknown> = {}, id = owner) => api().post(`${V}/health/mortalities`).set(as(id)).send({ farmId: farm, batchId: batch, count: 3, cause: 'DISEASE', ...over });
  const care = (over: Record<string, unknown> = {}, id = owner) => api().post(`${V}/health/care`).set(as(id)).send({ farmId: farm, kind: 'TREATMENT', productName: 'Produit du vétérinaire', ...over });

  beforeAll(async () => { ({ app, prisma, entitlements: ent, farms, tokenFor, consumer } = await createHealthApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "health"."incident_comments", "health"."incidents", "health"."mortalities", "health"."care", "health"."outbox_events"');
    ent.locked.clear(); farms.farms.clear();
    farm = farms.add(owner, [{ userId: sup, role: 'SUPERVISOR' }, { userId: agent, role: 'AGENT' }], [
      { id: batch, name: 'Lot chair 1', initialCount: 100, startedOn: new Date(`${day(-20)}T00:00:00Z`), active: true },
      { id: closed, name: 'Ancien lot', initialCount: 50, startedOn: new Date(`${day(-90)}T00:00:00Z`), active: false },
    ]);
  });

  describe('incidents', () => {
    it('donne à la console le nombre d\u2019incidents ouverts par ferme', async () => {
      await incident({ description: 'Toux' }, agent).expect(201);
      await api().get(`${V}/health/platform/farm-stats`).set(as(owner)).expect(403);
      const r = await api().get(`${V}/health/platform/farm-stats`).set({ Authorization: `Bearer ${tokenFor(randomUUID(), 'SUPPORT')}` }).expect(200);
      expect(r.body).toContainEqual({ farmId: farm, openIncidents: 1 });
    });
    it('est signalé par un agent, résolu par le propriétaire', async () => {
      const res = await incident({ affectedCount: 12, batchId: batch, description: 'Matin' }, agent).expect(201);
      expect(res.body).toMatchObject({ status: 'OPEN', severity: 'MEDIUM', affectedCount: 12, batchId: batch, reportedBy: agent, observedOn: day() });
      await api().patch(`${V}/health/incidents/${res.body.id}`).set(as(agent)).send({ severity: 'LOW' }).expect(403);
      const upd = await api().patch(`${V}/health/incidents/${res.body.id}`).set(as(sup)).send({ severity: 'HIGH' }).expect(200);
      expect(upd.body.severity).toBe('HIGH');
      const done = await api().post(`${V}/health/incidents/${res.body.id}/resolve`).set(as(owner)).send({ note: 'Revenu à la normale' }).expect(200);
      expect(done.body).toMatchObject({ status: 'RESOLVED', resolvedBy: owner, resolutionNote: 'Revenu à la normale' });
      expect((await api().post(`${V}/health/incidents/${res.body.id}/resolve`).set(as(owner)).send({}).expect(409)).body.code).toBe('INCIDENT_NOT_OPEN');
      expect((await api().patch(`${V}/health/incidents/${res.body.id}`).set(as(owner)).send({ title: 'Autre' }).expect(409)).body.code).toBe('INCIDENT_NOT_OPEN');
    });
    it('passe « en traitement », garde une liste de contrôle et une discussion avec photo', async () => {
      const id = (await incident({ severity: 'HIGH' }, agent).expect(201)).body.id;
      await api().post(`${V}/health/incidents/${id}/start`).set(as(agent)).expect(403);
      expect((await api().post(`${V}/health/incidents/${id}/start`).set(as(sup)).expect(200)).body.status).toBe('IN_PROGRESS');
      const list = [{ label: 'Isoler les sujets', done: true }, { label: 'Appeler le vétérinaire', done: false }];
      expect((await api().put(`${V}/health/incidents/${id}/checklist`).set(as(agent)).send({ items: list }).expect(200)).body.checklist).toEqual(list);
      await api().put(`${V}/health/incidents/${id}/checklist`).set(as(agent)).send({ items: [{ label: 'x', done: true }] }).expect(400);
      await api().put(`${V}/health/incidents/${id}/checklist`).set(as(stranger)).send({ items: [] }).expect(404);
      await api().post(`${V}/health/incidents/${id}/comments`).set(as(agent)).send({ text: 'Trois sujets isolés', photo: 'media:abc' }).expect(201);
      await api().post(`${V}/health/incidents/${id}/comments`).set(as(sup)).send({ text: 'Je viens voir' }).expect(201);
      await api().post(`${V}/health/incidents/${id}/comments`).set(as(agent)).send({}).expect(400);
      await api().post(`${V}/health/incidents/${id}/comments`).set(as(stranger)).send({ text: 'Intrus' }).expect(404);
      const msgs = (await api().get(`${V}/health/incident-comments?farmId=${farm}`).set(as(agent)).expect(200)).body;
      expect(msgs.map((m: { text: string }) => m.text)).toEqual(['Trois sujets isolés', 'Je viens voir']); expect(msgs[0]).toMatchObject({ photo: 'media:abc', authorId: agent });
      await api().get(`${V}/health/incident-comments?farmId=${farm}`).set(as(stranger)).expect(404);
      // encore compté comme ouvert, puis résolu
      expect((await api().get(`${V}/health/summary?farmId=${farm}`).set(as(owner)).expect(200)).body).toMatchObject({ openIncidents: 1, openHighSeverityIncidents: 1 });
      await api().post(`${V}/health/incidents/${id}/resolve`).set(as(owner)).send({ note: 'Réglé' }).expect(200);
      expect((await api().post(`${V}/health/incidents/${id}/comments`).set(as(agent)).send({ text: 'Trop tard' }).expect(409)).body.code).toBe('INCIDENT_NOT_OPEN');
      await api().delete(`${V}/health/incidents/${id}`).set(as(owner)).expect(204);
      expect(await prisma.incidentComment.count()).toBe(0);
    });
    it('filtre la liste et protège la ferme', async () => {
      const a = (await incident({ severity: 'HIGH' }).expect(201)).body;
      await incident({ title: 'Blessure au lot' }).expect(201);
      await api().post(`${V}/health/incidents/${a.id}/resolve`).set(as(owner)).send({}).expect(200);
      expect((await api().get(`${V}/health/incidents?farmId=${farm}&status=OPEN`).set(as(agent)).expect(200)).body.meta.total).toBe(1);
      expect((await api().get(`${V}/health/incidents?farmId=${farm}&severity=HIGH`).set(as(owner)).expect(200)).body.items[0].id).toBe(a.id);
      expect((await api().get(`${V}/health/incidents?farmId=${farm}`).set(as(stranger)).expect(404)).body.code).toBe('FARM_NOT_FOUND');
      expect((await api().get(`${V}/health/incidents/${a.id}`).set(as(stranger)).expect(404)).body.code).toBe('INCIDENT_NOT_FOUND');
      await api().get(`${V}/health/incidents/${randomUUID()}`).set(as(owner)).expect(404);
    });
    it('valide les données et le lot', async () => {
      await incident({ title: 'A' }).expect(400);
      await incident({ severity: 'TERRIBLE' }).expect(400);
      await incident({ observedOn: '25/12/2026' }).expect(400);
      await incident({ observedOn: day(3) }).expect(400);
      await incident({ affectedCount: 0 }).expect(400);
      expect((await incident({ batchId: randomUUID() }).expect(422)).body.code).toBe('BATCH_NOT_IN_FARM');
      await api().post(`${V}/health/incidents`).send({}).expect(401);
    });
    it('supprime (gestionnaire seulement)', async () => {
      const a = (await incident({}, agent).expect(201)).body;
      await api().delete(`${V}/health/incidents/${a.id}`).set(as(agent)).expect(403);
      await api().delete(`${V}/health/incidents/${a.id}`).set(as(sup)).expect(204);
      await api().get(`${V}/health/incidents/${a.id}`).set(as(owner)).expect(404);
    });
  });

  describe('mortalité', () => {
    it('enregistre les pertes et calcule le taux par lot', async () => {
      await loss({ count: 4 }, agent).expect(201);
      await loss({ count: 6, occurredOn: day(-10) }).expect(201);
      const s = (await api().get(`${V}/health/summary?farmId=${farm}`).set(as(owner)).expect(200)).body;
      expect(s.lossesLast7Days).toBe(4);
      expect(s.batches).toEqual([{ batchId: batch, name: 'Lot chair 1', initialCount: 100, totalLosses: 10, lossRatePercent: 10, lossesLast7Days: 4, remaining: 90 }]);
      const list = (await api().get(`${V}/health/mortalities?farmId=${farm}&batchId=${batch}`).set(as(sup)).expect(200)).body;
      expect(list.meta.total).toBe(2); expect(list.items[0].count).toBe(4);
      expect((await api().get(`${V}/health/mortalities?farmId=${farm}&from=${day(-5)}`).set(as(owner)).expect(200)).body.meta.total).toBe(1);
    });
    it('refuse un total supérieur à l\u2019effectif, un lot clôturé, une date impossible', async () => {
      await loss({ occurredOn: day(2), count: 1 }).expect(400);
      await loss({ count: 98 }).expect(201);
      const r = await loss({ count: 5 }).expect(422);
      expect(r.body).toMatchObject({ code: 'MORTALITY_EXCEEDS_BATCH', details: { remaining: 2 } });
      await loss({ count: 2 }).expect(201);
      expect((await loss({ batchId: closed }).expect(422)).body.code).toBe('BATCH_CLOSED');
      expect((await loss({ batchId: randomUUID() }).expect(422)).body.code).toBe('BATCH_NOT_IN_FARM');
      await loss({ count: 0 }).expect(400);
      await loss({ cause: 'MAGIE' }).expect(400);
    });
    it('refuse des pertes avant le début du lot et un incident étranger', async () => {
      expect((await loss({ occurredOn: day(-30), count: 1 }).expect(400)).body.message).toMatch(/début du lot/);
      expect((await loss({ incidentId: randomUUID(), count: 1 }).expect(404)).body.code).toBe('INCIDENT_NOT_FOUND');
      const i = (await incident().expect(201)).body;
      expect((await loss({ incidentId: i.id, count: 1 }).expect(201)).body.incidentId).toBe(i.id);
    });
    it('se supprime (gestionnaire seulement) et libère l\u2019effectif', async () => {
      const m = (await loss({ count: 100 }).expect(201)).body;
      await loss({ count: 1 }).expect(422);
      await api().delete(`${V}/health/mortalities/${m.id}`).set(as(agent)).expect(403);
      await api().delete(`${V}/health/mortalities/${m.id}`).set(as(sup)).expect(204);
      await loss({ count: 1 }).expect(201);
      await api().delete(`${V}/health/mortalities/${m.id}`).set(as(owner)).expect(404);
    });
  });

  describe('soins, délais d\u2019attente et rappels', () => {
    it('calcule la fin du délai d\u2019attente saisi', async () => {
      const r = (await care({ administeredOn: day(-2), withdrawalDays: 7, batchId: batch, note: 'selon ordonnance' }).expect(201)).body;
      expect(r).toMatchObject({ kind: 'TREATMENT', withdrawalDays: 7, withdrawalEndsOn: day(5), withdrawalActive: true, batchId: batch });
      await care({ administeredOn: day(-20), withdrawalDays: 5, productName: 'Ancien produit' }).expect(201);
      const w = (await api().get(`${V}/health/withdrawals?farmId=${farm}`).set(as(agent)).expect(200)).body;
      expect(w).toEqual([{ careId: r.id, batchId: batch, productName: 'Produit du vétérinaire', administeredOn: day(-2), withdrawalEndsOn: day(5), daysLeft: 5 }]);
      expect((await api().get(`${V}/health/summary?farmId=${farm}`).set(as(owner)).expect(200)).body.activeWithdrawals).toBe(1);
    });
    it('réserve l\u2019enregistrement aux gestionnaires', async () => {
      expect((await care({}, agent).expect(403)).body.code).toBe('HEALTH_NOT_ALLOWED');
      await care({}, sup).expect(201);
      expect((await care({}, stranger).expect(404)).body.code).toBe('FARM_NOT_FOUND');
    });
    it('valide les données', async () => {
      await care({ productName: 'X' }).expect(400);
      await care({ kind: 'MAGIC' }).expect(400);
      await care({ withdrawalDays: 400 }).expect(400);
      await care({ withdrawalDays: -1 }).expect(400);
      await care({ administeredOn: day(5) }).expect(400);
      await care({ administeredOn: day(-1), nextDueOn: day(-3) }).expect(400);
      expect((await care({ batchId: randomUUID() }).expect(422)).body.code).toBe('BATCH_NOT_IN_FARM');
    });
    it('gère les rappels de vaccin et les clôt au vaccin suivant', async () => {
      await care({ kind: 'VACCINATION', productName: 'Vaccin Newcastle', batchId: batch, administeredOn: day(-30), nextDueOn: day(-2) }).expect(201);
      await care({ kind: 'VACCINATION', productName: 'Vaccin Gumboro', batchId: batch, administeredOn: day(-1), nextDueOn: day(6) }).expect(201);
      await care({ kind: 'VACCINATION', productName: 'Vaccin lointain', batchId: batch, administeredOn: day(-1), nextDueOn: day(60) }).expect(201);
      const f = (await api().get(`${V}/health/follow-ups?farmId=${farm}`).set(as(owner)).expect(200)).body;
      expect(f.map((x: { productName: string; overdue: boolean; daysLeft: number }) => [x.productName, x.overdue, x.daysLeft])).toEqual([['Vaccin Newcastle', true, -2], ['Vaccin Gumboro', false, 6]]);
      expect((await api().get(`${V}/health/summary?farmId=${farm}`).set(as(owner)).expect(200)).body.followUps).toEqual({ overdue: 1, next14Days: 1 });
      await care({ kind: 'VACCINATION', productName: 'vaccin newcastle', batchId: batch, administeredOn: day(0) }).expect(201);
      const after = (await api().get(`${V}/health/follow-ups?farmId=${farm}`).set(as(owner)).expect(200)).body;
      expect(after.map((x: { productName: string }) => x.productName)).toEqual(['Vaccin Gumboro']);
    });
    it('liste, lit et supprime', async () => {
      const a = (await care({ kind: 'VET_VISIT', productName: 'Visite du vétérinaire' }).expect(201)).body;
      await care({ administeredOn: day(-3) }).expect(201);
      const list = (await api().get(`${V}/health/care?farmId=${farm}`).set(as(agent)).expect(200)).body;
      expect(list.meta.total).toBe(2); expect(list.items[0].id).toBe(a.id);
      expect((await api().get(`${V}/health/care?farmId=${farm}&kind=VET_VISIT`).set(as(owner)).expect(200)).body.meta.total).toBe(1);
      await api().get(`${V}/health/care/${a.id}`).set(as(agent)).expect(200);
      await api().get(`${V}/health/care/${a.id}`).set(as(stranger)).expect(404);
      await api().delete(`${V}/health/care/${a.id}`).set(as(agent)).expect(403);
      await api().delete(`${V}/health/care/${a.id}`).set(as(owner)).expect(204);
      await api().get(`${V}/health/care/${a.id}`).set(as(owner)).expect(404);
    });
  });

  describe('abonnement et événements', () => {
    it('refuse d\u2019écrire quand l\u2019abonnement est verrouillé, mais laisse lire', async () => {
      const i = (await incident().expect(201)).body;
      ent.locked.add(owner);
      expect((await incident().expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      expect((await loss().expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      expect((await care().expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      expect((await api().post(`${V}/health/incidents/${i.id}/resolve`).set(as(owner)).send({}).expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      await api().get(`${V}/health/incidents/${i.id}`).set(as(owner)).expect(200);
      await api().get(`${V}/health/summary?farmId=${farm}`).set(as(owner)).expect(200);
    });
    it('écrit les faits dans l\u2019outbox sans donnée sensible', async () => {
      await incident({ severity: 'HIGH' }).expect(201);
      await loss({ count: 2 }).expect(201);
      await care({ withdrawalDays: 3, administeredOn: day(-1), note: 'confidentiel' }).expect(201);
      const rows = await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } });
      expect(rows.map((r) => r.type).sort()).toEqual(['health.care.recorded', 'health.incident.reported', 'health.mortality.recorded']);
      const careEvent = rows.find((r) => r.type === 'health.care.recorded')!.payload as { farmId: string; payload: Record<string, unknown> };
      expect(careEvent.farmId).toBe(farm);
      expect(careEvent.payload).toMatchObject({ withdrawalEndsOn: day(2), ownerId: owner });
      expect(JSON.stringify(rows)).not.toContain('confidentiel');
    });
    it('nettoie le carnet quand la ferme ou le lot est supprimé', async () => {
      const i = (await incident({ batchId: batch }).expect(201)).body;
      await loss().expect(201); await care({ batchId: batch }).expect(201);
      const ev = (type: string, payload: Record<string, unknown>) => ({ id: randomUUID(), type, version: 1, occurredAt: new Date().toISOString(), farmId: farm, actorId: null, payload });
      await consumer.handle(ev(FarmEvents.BatchDeleted, { farmId: farm, batchId: batch }));
      expect(await prisma.mortality.count()).toBe(0); expect(await prisma.care.count()).toBe(0);
      expect((await api().get(`${V}/health/incidents/${i.id}`).set(as(owner)).expect(200)).body.batchId).toBeNull();
      await consumer.handle(ev(FarmEvents.FarmDeleted, { farmId: farm }));
      expect(await prisma.incident.count()).toBe(0);
    });
  });
});
