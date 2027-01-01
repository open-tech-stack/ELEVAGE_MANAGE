import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FarmEvents } from '@elevage/contracts';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { FakeEntitlements, FakeFarms, FakeFinance, FakeHealth, FakeTasks, createProductionApp, uidOf } from './helpers';

const V = '/api/v1';
const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('Service production (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication; let prisma: PrismaService; let ent: FakeEntitlements; let farms: FakeFarms; let tasks: FakeTasks; let health: FakeHealth; let finance: FakeFinance;
  let tokenFor: (id: string, plat?: string) => string; let consumer: Awaited<ReturnType<typeof createProductionApp>>['consumer'];
  const owner = randomUUID(); const sup = randomUUID(); const agent = randomUUID(); const stranger = randomUUID();
  const batch = randomUUID(); const closed = randomUUID();
  let farm: string;
  const api = () => request(app.getHttpServer());
  const as = (id: string) => ({ Authorization: `Bearer ${tokenFor(id)}` });
  const event = (over: Record<string, unknown> = {}, id = owner) => api().post(`${V}/production/events`).set(as(id)).send({ farmId: farm, batchId: batch, type: 'FEEDING', kg: 25, ...over });
  const newItem = (over: Record<string, unknown> = {}, id = owner) => api().post(`${V}/production/stock`).set(as(id)).send({ farmId: farm, species: 'BROILER', name: 'Aliment chair', unit: 'kg', qty: 100, dailyUse: 40, unitCost: 400, ...over });
  const stock = async (id = owner) => (await api().get(`${V}/production/stock`).query({ farmId: farm }).set(as(id)).expect(200)).body as Array<{ id: string; qty: number; low: boolean; daysLeft: number | null }>;

  beforeAll(async () => { ({ app, prisma, entitlements: ent, farms, tasks, health, finance, tokenFor, consumer } = await createProductionApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "production"."batch_events", "production"."stock_items", "production"."stock_moves", "production"."protocol_applications", "production"."template_validations", "production"."outbox_events"');
    ent.locked.clear(); farms.farms.clear(); tasks.created = []; tasks.failAfter = null; health.losses.clear(); finance.sold.clear();
    farm = farms.add(owner, [{ userId: sup, role: 'SUPERVISOR' }, { userId: agent, role: 'AGENT' }], [
      { id: batch, name: 'Lot chair 1', species: 'BROILER', initialCount: 500, startedOn: new Date(`${day(-20)}T00:00:00Z`), active: true },
      { id: closed, name: 'Ancien lot', species: 'BROILER', initialCount: 50, startedOn: new Date(`${day(-90)}T00:00:00Z`), active: false },
    ]);
  });

  describe('validation des protocoles', () => {
    const plat = (r: string) => ({ Authorization: `Bearer ${tokenFor(randomUUID(), r)}` });
    it('est visible de tous, posée par le rôle Contenu seulement', async () => {
      const before = (await api().get(`${V}/production/template-status`).set(as(owner)).expect(200)).body;
      expect(before.find((t: { code: string }) => t.code === 'broiler')).toMatchObject({ validatedBy: null });
      await api().post(`${V}/production/platform/templates/broiler/validate`).set(as(owner)).send({ validatedBy: 'Dr X' }).expect(403);
      await api().post(`${V}/production/platform/templates/broiler/validate`).set(plat('SUPPORT')).send({ validatedBy: 'Dr X' }).expect(403);
      await api().post(`${V}/production/platform/templates/inconnu/validate`).set(plat('CONTENT')).send({ validatedBy: 'Dr X' }).expect(404);
      await api().post(`${V}/production/platform/templates/broiler/validate`).set(plat('CONTENT')).send({ validatedBy: '' }).expect(400);
      await api().post(`${V}/production/platform/templates/broiler/validate`).set(plat('CONTENT')).send({ validatedBy: 'Dr Ouédraogo, vétérinaire' }).expect(201);
      const after = (await api().get(`${V}/production/template-status`).set(as(agent)).expect(200)).body;
      expect(after.find((t: { code: string }) => t.code === 'broiler')).toMatchObject({ validatedBy: 'Dr Ouédraogo, vétérinaire' });
      expect(after.find((t: { code: string }) => t.code === 'catfish').validatedBy).toBeNull();
    });
    it('tombe quand la version du protocole a changé', async () => {
      await prisma.$executeRawUnsafe(`INSERT INTO "production"."template_validations" ("code","version","validatedBy","userId") VALUES ('catfish', 0, 'Ancien', '${randomUUID()}')`);
      expect((await api().get(`${V}/production/template-status`).set(as(owner)).expect(200)).body.find((t: { code: string }) => t.code === 'catfish').validatedBy).toBeNull();
    });
  });

  describe('journal du lot', () => {
    it('donne à la console le nombre d\u2019articles de stock bas par ferme', async () => {
      await api().get(`${V}/production/platform/farm-stats`).set(as(owner)).expect(403);
      const r = await api().get(`${V}/production/platform/farm-stats`).set({ Authorization: `Bearer ${tokenFor(randomUUID(), 'SUPPORT')}` }).expect(200);
      expect(Array.isArray(r.body)).toBe(true);
    });
    it('accepte distribution, pesée, eau et note d\u2019un agent', async () => {
      const f = await event({ kg: 22.5, note: 'matin' }, agent).expect(201);
      expect(f.body).toMatchObject({ type: 'FEEDING', kg: 22.5, recordedBy: agent, occurredOn: day(), count: null, stockItemId: null });
      expect((await event({ type: 'WEIGHING', kg: undefined, avgWeightG: 640, sampleSize: 20 }, agent).expect(201)).body).toMatchObject({ avgWeightG: 640, sampleSize: 20 });
      expect((await event({ type: 'WATER', kg: undefined, temp: 27.5, ph: 7.2 }, agent).expect(201)).body).toMatchObject({ temp: 27.5, ph: 7.2, o2: null });
      expect((await event({ type: 'NOTE', kg: undefined, note: 'Poussins actifs' }, agent).expect(201)).body.note).toBe('Poussins actifs');
      const list = await api().get(`${V}/production/events`).query({ farmId: farm, batchId: batch }).set(as(agent)).expect(200);
      expect(list.body.meta.total).toBe(4);
      expect((await api().get(`${V}/production/events`).query({ farmId: farm, type: 'WEIGHING' }).set(as(owner)).expect(200)).body.meta.total).toBe(1);
    });

    it('réserve ajout et perte d\u2019animaux aux responsables', async () => {
      expect((await event({ type: 'ADD', kg: undefined, count: 10 }, agent).expect(403)).body.code).toBe('PRODUCTION_NOT_ALLOWED');
      await event({ type: 'ADD', kg: undefined, count: 10 }, sup).expect(201);
      await event({ type: 'LOSS', kg: undefined, count: 2, note: 'envolés' }, owner).expect(201);
    });

    it('vérifie les données de chaque type', async () => {
      await event({ kg: undefined }).expect(400);
      await event({ kg: 0 }).expect(400);
      await event({ type: 'WEIGHING', kg: undefined }).expect(400);
      await event({ type: 'WATER', kg: undefined }).expect(400);
      await event({ type: 'WATER', kg: undefined, ph: 15 }).expect(400);
      await event({ type: 'NOTE', kg: undefined }).expect(400);
      await event({ type: 'ADD', kg: undefined, count: 0 }).expect(400);
      await event({ occurredOn: day(3) }).expect(400);
      await event({ occurredOn: day(-40) }).expect(400);
      await event({ occurredAt: '25:61' }).expect(400);
      await event({ type: 'WEIGHING', kg: undefined, avgWeightG: 500, stockItemId: randomUUID() }).expect(400);
      await api().post(`${V}/production/events`).send({}).expect(401);
    });

    it('protège l\u2019accès : inconnu, lot clôturé, lot d\u2019une autre ferme, abonnement', async () => {
      await event({}, stranger).expect(404);
      expect((await event({ batchId: closed }).expect(422)).body.code).toBe('BATCH_CLOSED');
      expect((await event({ batchId: randomUUID() }).expect(422)).body.code).toBe('BATCH_NOT_IN_FARM');
      const e = (await event().expect(201)).body;
      ent.locked.add(owner);
      expect((await event().expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      await api().get(`${V}/production/events`).query({ farmId: farm }).set(as(agent)).expect(200);
      await api().delete(`${V}/production/events/${e.id}`).set(as(owner)).expect(403);
    });

    it('permet la suppression aux responsables seulement', async () => {
      const e = (await event({}, agent).expect(201)).body;
      await api().delete(`${V}/production/events/${e.id}`).set(as(agent)).expect(403);
      await api().delete(`${V}/production/events/${e.id}`).set(as(stranger)).expect(404);
      await api().delete(`${V}/production/events/${e.id}`).set(as(sup)).expect(204);
      await api().delete(`${V}/production/events/${e.id}`).set(as(sup)).expect(404);
    });

    it('publie les faits dans l\u2019outbox', async () => {
      const e = (await event().expect(201)).body;
      await api().delete(`${V}/production/events/${e.id}`).set(as(owner)).expect(204);
      const types = (await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } })).map((r) => r.type);
      expect(types).toEqual(['production.batch_event.recorded', 'production.batch_event.deleted']);
    });
  });

  describe('stock', () => {
    it('est géré par les responsables, lisible par tous', async () => {
      expect((await newItem({}, agent).expect(403)).body.code).toBe('PRODUCTION_NOT_ALLOWED');
      const item = (await newItem({}, sup).expect(201)).body;
      expect(item).toMatchObject({ name: 'Aliment chair', qty: 100, daysLeft: 2, low: true });
      expect((await newItem().expect(409)).body.code).toBe('STOCK_ITEM_NAME_TAKEN');
      expect((await newItem({ name: 'aliment CHAIR' }).expect(409)).body.code).toBe('STOCK_ITEM_NAME_TAKEN');
      expect(await stock(agent)).toHaveLength(1);
      await api().get(`${V}/production/stock`).query({ farmId: farm }).set(as(stranger)).expect(404);
      const upd = await api().patch(`${V}/production/stock/${item.id}`).set(as(owner)).send({ dailyUse: 10, qty: 99999 }).expect(400);
      expect(upd.body.statusCode).toBe(400);
      const ok = await api().patch(`${V}/production/stock/${item.id}`).set(as(owner)).send({ dailyUse: 10, unitCost: 450 }).expect(200);
      expect(ok.body).toMatchObject({ qty: 100, dailyUse: 10, unitCost: 450, daysLeft: 10, low: false });
      await api().patch(`${V}/production/stock/${item.id}`).set(as(agent)).send({ dailyUse: 1 }).expect(403);
    });

    it('trace un stock initial, des entrées et des ajustements sans passer sous zéro', async () => {
      const item = (await newItem().expect(201)).body;
      const moves = () => api().get(`${V}/production/stock-moves`).query({ farmId: farm, itemId: item.id }).set(as(owner)).expect(200);
      expect((await moves()).body.items.map((m: { label: string }) => m.label)).toEqual(['Stock initial']);
      const r = await api().post(`${V}/production/stock/${item.id}/moves`).set(as(sup)).send({ kind: 'RECEIPT', qty: 400, label: 'Achat noté' }).expect(201);
      expect(r.body.qty).toBe(500);
      await api().post(`${V}/production/stock/${item.id}/moves`).set(as(sup)).send({ kind: 'RECEIPT', qty: -5 }).expect(400);
      await api().post(`${V}/production/stock/${item.id}/moves`).set(as(sup)).send({ kind: 'ADJUST', qty: 0 }).expect(400);
      await api().post(`${V}/production/stock/${item.id}/moves`).set(as(agent)).send({ kind: 'RECEIPT', qty: 5 }).expect(403);
      expect((await api().post(`${V}/production/stock/${item.id}/moves`).set(as(owner)).send({ kind: 'ADJUST', qty: -1000 }).expect(422)).body.code).toBe('STOCK_INSUFFICIENT');
      expect((await api().post(`${V}/production/stock/${item.id}/moves`).set(as(owner)).send({ kind: 'ADJUST', qty: -0.3, label: 'Perte' }).expect(201)).body.qty).toBe(499.7);
      const all = (await moves()).body;
      expect(all.meta.total).toBe(3);
      expect(all.items[0]).toMatchObject({ kind: 'ADJUST', delta: -0.3 });
    });

    it('débite le stock à la distribution et le recrédite à la suppression', async () => {
      const item = (await newItem().expect(201)).body;
      const e = (await event({ kg: 30, stockItemId: item.id }, agent).expect(201)).body;
      expect(e.stockItemId).toBe(item.id);
      expect((await stock())[0].qty).toBe(70);
      const move = (await api().get(`${V}/production/stock-moves`).query({ farmId: farm, itemId: item.id }).set(as(owner)).expect(200)).body.items[0];
      expect(move).toMatchObject({ kind: 'USE', delta: -30, batchEventId: e.id });
      await api().delete(`${V}/production/events/${e.id}`).set(as(owner)).expect(204);
      expect((await stock())[0].qty).toBe(100);
    });

    it('refuse une distribution qui dépasse le stock sans rien enregistrer', async () => {
      const item = (await newItem({ qty: 10 }).expect(201)).body;
      const r = await event({ kg: 25, stockItemId: item.id }).expect(422);
      expect(r.body).toMatchObject({ code: 'STOCK_INSUFFICIENT', details: { available: 10 } });
      expect(await prisma.batchEvent.count()).toBe(0);
      expect((await stock())[0].qty).toBe(10);
    });

    it('ne laisse pas deux distributions simultanées passer sous zéro', async () => {
      const item = (await newItem({ qty: 100 }).expect(201)).body;
      const codes = (await Promise.all([event({ kg: 60, stockItemId: item.id }), event({ kg: 60, stockItemId: item.id })])).map((r) => r.status).sort();
      expect(codes).toEqual([201, 422]);
      expect((await stock())[0].qty).toBe(40);
      expect(await prisma.batchEvent.count()).toBe(1);
    });

    it('contrôle l\u2019article utilisé (autre ferme, autre unité)', async () => {
      expect((await event({ stockItemId: randomUUID() }).expect(404)).body.code).toBe('STOCK_ITEM_NOT_FOUND');
      const sac = (await newItem({ name: 'Sacs', unit: 'sac' }).expect(201)).body;
      await event({ stockItemId: sac.id }).expect(400);
      const other = farms.add(stranger, [], []);
      const foreign = (await api().post(`${V}/production/stock`).set(as(stranger)).send({ farmId: other, species: 'BROILER', name: 'Aliment', unit: 'kg', qty: 5 }).expect(201)).body;
      expect((await event({ stockItemId: foreign.id }).expect(404)).body.code).toBe('STOCK_ITEM_NOT_FOUND');
    });

    it('signale les ruptures proches et émet un fait de stock bas', async () => {
      const item = (await newItem({ qty: 100, dailyUse: 20 }).expect(201)).body;
      await newItem({ name: 'Vitamines', unit: 'kg', qty: 500, dailyUse: 1 }).expect(201);
      await event({ kg: 30, stockItemId: item.id }).expect(201);
      const s = (await api().get(`${V}/production/summary`).query({ farmId: farm }).set(as(agent)).expect(200)).body;
      expect(s.stockAlerts.map((a: { name: string }) => a.name)).toEqual(['Aliment chair']);
      expect(s.stockAlerts[0]).toMatchObject({ qty: 70, daysLeft: 3 });
      expect(s.activeBatches).toEqual([expect.objectContaining({ batchId: batch, feedKg7Days: 30, lastWeighingAvgG: null })]);
      expect((await prisma.outboxEvent.findMany()).map((r) => r.type)).toContain('production.stock.low');
    });

    it('supprime un article avec son historique', async () => {
      const item = (await newItem().expect(201)).body;
      await api().delete(`${V}/production/stock/${item.id}`).set(as(agent)).expect(403);
      await api().delete(`${V}/production/stock/${item.id}`).set(as(owner)).expect(204);
      expect(await prisma.stockMove.count()).toBe(0);
      await api().delete(`${V}/production/stock/${item.id}`).set(as(owner)).expect(404);
    });
  });

  describe('chiffres du lot', () => {
    it('calcule aliment, croissance, effectif et indice de consommation', async () => {
      await event({ kg: 100 }).expect(201); await event({ kg: 150 }).expect(201);
      await event({ type: 'ADD', kg: undefined, count: 20 }).expect(201);
      await event({ type: 'LOSS', kg: undefined, count: 5 }).expect(201);
      await event({ type: 'WEIGHING', kg: undefined, avgWeightG: 800, sampleSize: 25, occurredOn: day(-2) }).expect(201);
      await event({ type: 'WEIGHING', kg: undefined, avgWeightG: 900, sampleSize: 25 }).expect(201);
      await event({ type: 'WATER', kg: undefined, ph: 7, temp: 26 }).expect(201);
      health.losses.set(batch, 15);
      const s = (await api().get(`${V}/production/batches/${batch}/stats`).query({ farmId: farm }).set(as(agent)).expect(200)).body;
      expect(s).toMatchObject({ batchId: batch, initialCount: 500, added: 20, lost: 5, declaredLosses: 15, liveCount: 500, feedKg: 250, feedingsCount: 2, dayOfCycle: 21, protocolApplied: false });
      expect(s.sold).toBe(0);
      expect(s.lastWeighing.avgWeightG).toBe(900); expect(s.weighings).toHaveLength(2);
      expect(s.lastWater).toMatchObject({ ph: 7, temp: 26 });
      // gain = 500 × 0,9 − 520 × 0,042 = 428,16 kg → 250 / 428,16 ≈ 0,58
      expect(s.fcr).toBeCloseTo(0.58, 2);
      expect(s.targetWeightG).toBeGreaterThan(0); expect(typeof s.weightGapPercent).toBe('number');
    });
    it('déduit les animaux vendus de l\u2019effectif vivant', async () => {
      health.losses.set(batch, 10); finance.sold.set(batch, 120);
      const s = (await api().get(`${V}/production/batches/${batch}/stats`).query({ farmId: farm }).set(as(agent)).expect(200)).body;
      expect(s).toMatchObject({ sold: 120, declaredLosses: 10, liveCount: 370 });
    });
    it('laisse l\u2019indice vide sans pesée ni suivi des pertes', async () => {
      await event({ kg: 100 }).expect(201);
      const s = (await api().get(`${V}/production/batches/${batch}/stats`).query({ farmId: farm }).set(as(agent)).expect(200)).body;
      expect(s).toMatchObject({ feedKg: 100, fcr: null, lastWeighing: null, liveCount: null });
      await api().get(`${V}/production/batches/${randomUUID()}/stats`).query({ farmId: farm }).set(as(agent)).expect(422);
    });
  });

  describe('protocoles', () => {
    it('liste et détaille les modèles par espèce', async () => {
      const list = (await api().get(`${V}/production/templates`).set(as(agent)).expect(200)).body as Array<{ code: string }>;
      expect(list.map((t) => t.code).sort()).toEqual(['broiler', 'catfish']);
      const t = (await api().get(`${V}/production/templates/CATFISH`).set(as(agent)).expect(200)).body;
      expect(t).toMatchObject({ code: 'catfish', species: 'CATFISH' }); expect(t.water.phMin).toBeGreaterThan(0);
      expect((await api().get(`${V}/production/templates/chevre`).set(as(agent)).expect(404)).body.code).toBe('PROTOCOL_TEMPLATE_NOT_FOUND');
      await api().get(`${V}/production/templates`).expect(401);
    });

    it('crée les tâches du lot avec le jeton du responsable, une seule fois', async () => {
      const r = await api().post(`${V}/production/batches/${batch}/protocol`).set(as(sup)).send({ farmId: farm, assigneeId: agent }).expect(201);
      expect(r.body).toMatchObject({ batchId: batch, templateCode: 'broiler', templateVersion: 1 });
      expect(r.body.tasksCreated).toBeGreaterThan(5);
      expect(tasks.created).toHaveLength(r.body.tasksCreated);
      expect(tasks.created.every((t) => t.assigneeId === agent && t.batchId === batch && t.farmId === farm && uidOf(t.bearer) === sup)).toBe(true);
      // Lot démarré il y a 20 jours : la préparation d'avant l'arrivée est déjà passée, donc non créée.
      expect(tasks.created.some((t) => t.title.includes('Nettoyer et désinfecter'))).toBe(false);
      expect((await api().post(`${V}/production/batches/${batch}/protocol`).set(as(owner)).send({ farmId: farm }).expect(409)).body.code).toBe('PROTOCOL_ALREADY_APPLIED');
      expect((await api().get(`${V}/production/batches/${batch}/stats`).query({ farmId: farm }).set(as(agent)).expect(200)).body.protocolApplied).toBe(true);
    });

    it('crée aussi les tâches passées sur demande', async () => {
      const r = await api().post(`${V}/production/batches/${batch}/protocol`).set(as(owner)).send({ farmId: farm, includePast: true }).expect(201);
      expect(tasks.created.some((t) => t.title.includes('Nettoyer et désinfecter'))).toBe(true);
      expect(r.body.tasksCreated).toBe(tasks.created.length);
    });

    it('réserve l\u2019application aux responsables et respecte l\u2019abonnement et le lot', async () => {
      await api().post(`${V}/production/batches/${batch}/protocol`).set(as(agent)).send({ farmId: farm }).expect(403);
      await api().post(`${V}/production/batches/${batch}/protocol`).set(as(stranger)).send({ farmId: farm }).expect(404);
      expect((await api().post(`${V}/production/batches/${closed}/protocol`).set(as(owner)).send({ farmId: farm }).expect(422)).body.code).toBe('BATCH_CLOSED');
      ent.locked.add(owner);
      await api().post(`${V}/production/batches/${batch}/protocol`).set(as(owner)).send({ farmId: farm }).expect(403);
      expect(tasks.created).toHaveLength(0);
    });

    it('se laisse relancer si le service des tâches tombe en route', async () => {
      tasks.failAfter = 2;
      await api().post(`${V}/production/batches/${batch}/protocol`).set(as(owner)).send({ farmId: farm }).expect(500);
      expect(await prisma.protocolApplication.count()).toBe(0);
      tasks.failAfter = null; tasks.created = [];
      await api().post(`${V}/production/batches/${batch}/protocol`).set(as(owner)).send({ farmId: farm }).expect(201);
      expect(tasks.created.length).toBeGreaterThan(5);
    });
  });

  describe('cohérence avec les fermes', () => {
    it('supprime journal, stock et protocoles avec le lot puis la ferme', async () => {
      const item = (await newItem().expect(201)).body;
      await event({ stockItemId: item.id, kg: 5 }).expect(201);
      await api().post(`${V}/production/batches/${batch}/protocol`).set(as(owner)).send({ farmId: farm }).expect(201);
      const ev = (type: string, payload: Record<string, unknown>) => ({ id: randomUUID(), type, version: 1, occurredAt: new Date().toISOString(), farmId: farm, actorId: null, payload });
      await consumer.handle(ev(FarmEvents.BatchDeleted, { farmId: farm, batchId: batch }));
      expect(await prisma.batchEvent.count()).toBe(0); expect(await prisma.protocolApplication.count()).toBe(0); expect(await prisma.stockItem.count()).toBe(1);
      await consumer.handle(ev(FarmEvents.FarmDeleted, { farmId: farm }));
      expect(await prisma.stockItem.count()).toBe(0); expect(await prisma.stockMove.count()).toBe(0);
    });
  });
});
