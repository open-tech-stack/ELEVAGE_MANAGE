import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { FakeAccounts, FakeEntitlements, PRO_LIMITS, createFarmsApp, resetDatabase } from './helpers';

const V = '/api/v1';

describe('Service farms (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication; let prisma: PrismaService; let ent: FakeEntitlements; let tokenFor: (id: string, plat?: string) => string; let accounts: FakeAccounts;
  const owner = randomUUID(); const other = randomUUID();
  const api = () => request(app.getHttpServer());
  const as = (id: string) => ({ Authorization: `Bearer ${tokenFor(id)}` });

  const createFarm = (name = 'Ferme Sawadogo', id = owner) => api().post(`${V}/farms`).set(as(id)).send({ name, location: 'Koudougou' });
  const startBatch = (farmId: string, over: Record<string, unknown> = {}, id = owner) =>
    api().post(`${V}/farms/${farmId}/batches`).set(as(id)).send({ species: 'BROILER', name: 'Bande 1', initialCount: 500, startedOn: '2026-12-01', ...over });
  const addMember = (farmId: string, over: Record<string, unknown> = {}, id = owner) =>
    api().post(`${V}/farms/${farmId}/members`).set(as(id)).send({ name: 'Issa Ouedraogo', phone: '70123456', role: 'AGENT', remuneration: { amount: 30000, period: 'MONTHLY' }, ...over });

  beforeAll(async () => { ({ app, prisma, entitlements: ent, tokenFor, accounts } = await createFarmsApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetDatabase(prisma); accounts.byPhone.clear(); accounts.resets = []; ent.set(owner, {}); ent.set(other, {}); });

  describe('fermes', () => {
    it('crée, liste, lit et modifie une ferme', async () => {
      const f = await createFarm().expect(201);
      expect(f.body).toMatchObject({ name: 'Ferme Sawadogo', myRole: 'OWNER', ownerId: owner });
      const list = await api().get(`${V}/farms`).set(as(owner)).expect(200);
      expect(list.body).toHaveLength(1);
      const one = await api().get(`${V}/farms/${f.body.id}`).set(as(owner)).expect(200);
      expect(one.body.counts).toEqual({ members: 0, activeBatches: 0, closedBatches: 0 });
      const up = await api().patch(`${V}/farms/${f.body.id}`).set(as(owner)).send({ name: 'Ferme Nord', location: null }).expect(200);
      expect(up.body).toMatchObject({ name: 'Ferme Nord', location: null });
    });

    it('garde les réglages de la ferme, avec des bornes', async () => {
      const f = await createFarm().expect(201);
      expect(f.body.settings).toEqual({ lateAfterHours: 2, lowStockDays: 3, mortalityAlertPct: 5, supervisorSeesMargin: false });
      const up = await api().patch(`${V}/farms/${f.body.id}`).set(as(owner)).send({ lateAfterHours: 4, lowStockDays: 5, mortalityAlertPct: 1.5, supervisorSeesMargin: true }).expect(200);
      expect(up.body.settings).toEqual({ lateAfterHours: 4, lowStockDays: 5, mortalityAlertPct: 1.5, supervisorSeesMargin: true });
      await api().patch(`${V}/farms/${f.body.id}`).set(as(owner)).send({ lowStockDays: 0 }).expect(400);
      expect((await api().get(`${V}/farms/${f.body.id}`).set(as(owner)).expect(200)).body.settings.lowStockDays).toBe(5);
    });

    it('cache la ferme d\u2019un propriétaire aux autres', async () => {
      const f = await createFarm().expect(201);
      expect((await api().get(`${V}/farms/${f.body.id}`).set(as(other)).expect(404)).body.code).toBe('FARM_NOT_FOUND');
      await api().patch(`${V}/farms/${f.body.id}`).set(as(other)).send({ name: 'Pirate' }).expect(404);
      await api().delete(`${V}/farms/${f.body.id}`).set(as(other)).expect(404);
      expect((await api().get(`${V}/farms`).set(as(other)).expect(200)).body).toEqual([]);
    });

    it('exige un abonnement actif pour créer une ferme', async () => {
      const stranger = randomUUID();
      const res = await createFarm('Ferme X', stranger).expect(403);
      expect(res.body).toMatchObject({ code: 'SUBSCRIPTION_LOCKED', details: { state: 'NONE' } });
      ent.set(stranger, { state: 'PENDING', locked: true, plan: null });
      expect((await createFarm('Ferme X', stranger).expect(403)).body.details.state).toBe('PENDING');
    });

    it('respecte la limite de fermes de la formule', async () => {
      ent.set(owner, { limits: { ...PRO_LIMITS, farms: 1 } });
      await createFarm().expect(201);
      const res = await createFarm('Deuxième').expect(422);
      expect(res.body).toMatchObject({ code: 'PLAN_LIMIT_REACHED', details: { resource: 'fermes', limit: 1, current: 1 } });
    });

    it('garde toujours au moins une ferme et refuse de supprimer avec des lots en cours', async () => {
      const a = await createFarm('Ferme A').expect(201);
      expect((await api().delete(`${V}/farms/${a.body.id}`).set(as(owner)).expect(409)).body.code).toBe('LAST_FARM');
      const b = await createFarm('Ferme B').expect(201);
      const batch = await startBatch(b.body.id).expect(201);
      const blocked = await api().delete(`${V}/farms/${b.body.id}`).set(as(owner)).expect(409);
      expect(blocked.body).toMatchObject({ code: 'FARM_HAS_ACTIVE_BATCHES', details: { activeBatches: 1 } });
      await api().post(`${V}/farms/${b.body.id}/batches/${batch.body.id}/close`).set(as(owner)).send({}).expect(200);
      await api().delete(`${V}/farms/${b.body.id}`).set(as(owner)).expect(204);
      expect((await api().get(`${V}/farms`).set(as(owner)).expect(200)).body.map((f: { name: string }) => f.name)).toEqual(['Ferme A']);
    });

    it('passe en lecture seule quand l\u2019abonnement est verrouillé', async () => {
      const f = await createFarm().expect(201);
      ent.set(owner, { state: 'EXPIRED', locked: true });
      await api().get(`${V}/farms/${f.body.id}`).set(as(owner)).expect(200);
      expect((await api().patch(`${V}/farms/${f.body.id}`).set(as(owner)).send({ name: 'Autre' }).expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      await startBatch(f.body.id).expect(403);
      await addMember(f.body.id).expect(403);
    });

    it('valide les données', async () => {
      expect((await api().post(`${V}/farms`).set(as(owner)).send({ name: 'A' }).expect(400)).body.code).toBe('VALIDATION_ERROR');
      await api().get(`${V}/farms`).expect(401);
      await api().get(`${V}/farms/pas-un-uuid`).set(as(owner)).expect(400);
    });
  });

  describe('console Open Numeric', () => {
    it('liste toutes les fermes au personnel de la plateforme, sans téléphone ni salaire', async () => {
      const f = await createFarm().expect(201);
      await startBatch(f.body.id).expect(201);
      await addMember(f.body.id, { name: 'Issa', role: 'AGENT', remuneration: { amount: 20000, period: 'MONTHLY' } }).expect(201);
      const staff = randomUUID();
      const res = await api().get(`${V}/farms/platform/all`).set({ Authorization: `Bearer ${tokenFor(staff, 'SUPPORT')}` }).expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({ name: 'Ferme Sawadogo', ownerId: owner, members: [{ name: 'Issa', role: 'AGENT', active: true }], batches: [{ status: 'ACTIVE' }] });
      expect(JSON.stringify(res.body)).not.toMatch(/phone|salary|remuneration|\+226/);
      await api().get(`${V}/farms/platform/all`).set(as(owner)).expect(403);
      await api().get(`${V}/farms/platform/all`).expect(401);
    });
  });

  describe('suspension d\u2019une ferme par Open Numeric', () => {
    it('bloque toute la ferme avec le motif, puis la rend', async () => {
      const f = (await createFarm().expect(201)).body;
      const m = (await addMember(f.id).expect(201)).body.member;
      const support = { Authorization: `Bearer ${tokenFor(randomUUID(), 'SUPPORT')}` };
      await api().post(`${V}/farms/platform/${f.id}/suspend`).set(as(owner)).send({ reason: 'Paiement contesté' }).expect(403);
      await api().post(`${V}/farms/platform/${f.id}/suspend`).set(support).send({ reason: 'x' }).expect(400);
      expect((await api().post(`${V}/farms/platform/${f.id}/suspend`).set(support).send({ reason: 'Paiement contesté' }).expect(200)).body).toMatchObject({ suspended: true, suspendedReason: 'Paiement contesté' });
      const blocked = await api().get(`${V}/farms/${f.id}`).set(as(owner)).expect(423);
      expect(blocked.body.code).toBe('FARM_SUSPENDED'); expect(blocked.body.message).toContain('Paiement contesté');
      await api().get(`${V}/farms/${f.id}/batches`).set(as(m.userId)).expect(423);
      await api().patch(`${V}/farms/${f.id}`).set(as(owner)).send({ name: 'Autre' }).expect(423);
      const mine = (await api().get(`${V}/farms`).set(as(owner)).expect(200)).body;
      expect(mine[0]).toMatchObject({ id: f.id, suspended: true, suspendedReason: 'Paiement contesté' });
      expect((await api().get(`${V}/farms/platform/all`).set(support).expect(200)).body.find((x: { id: string }) => x.id === f.id).suspended).toBe(true);
      await api().post(`${V}/farms/platform/${f.id}/resume`).set(support).expect(200);
      await api().get(`${V}/farms/${f.id}`).set(as(owner)).expect(200);
      expect((await api().get(`${V}/farms`).set(as(owner)).expect(200)).body[0]).toMatchObject({ suspended: false, suspendedReason: null });
    });
  });

  describe('équipe et rémunération', () => {
    it('ajoute un agent avec sa rémunération, crée son compte et renvoie le code une fois', async () => {
      const f = await createFarm().expect(201);
      const res = await addMember(f.body.id).expect(201);
      expect(res.body).toMatchObject({ accountCreated: true, accessCode: '482913', member: { role: 'AGENT', phone: '+22670123456', remuneration: { amount: 30000, period: 'MONTHLY' } } });
      const list = await api().get(`${V}/farms/${f.body.id}/members`).set(as(owner)).expect(200);
      expect(list.body[0].remuneration).toEqual({ amount: 30000, period: 'MONTHLY' });
      expect(list.body[0].accessCode).toBeUndefined();
    });

    it('redonne un code à un membre, pour le propriétaire seulement', async () => {
      const f = await createFarm().expect(201);
      const m = (await addMember(f.body.id).expect(201)).body.member;
      const r = await api().post(`${V}/farms/${f.body.id}/members/${m.id}/reset-code`).set(as(owner)).expect(200);
      expect(r.body).toEqual({ accessCode: '739104' });
      expect(accounts.resets).toEqual([{ userId: m.userId, ownerId: owner }]);
      await api().post(`${V}/farms/${f.body.id}/members/${m.id}/reset-code`).set(as(other)).expect(404);
      await api().post(`${V}/farms/${f.body.id}/members/${m.id}/reset-code`).set(as(m.userId)).expect(404);
    });

    it('donne aux autres services les responsables de la ferme : propriétaire et superviseurs actifs, pas les agents', async () => {
      const f = await createFarm().expect(201);
      const sup = (await addMember(f.body.id, { role: 'SUPERVISOR', phone: '70555555' }).expect(201)).body.member;
      await addMember(f.body.id, { role: 'AGENT', phone: '70666666' }).expect(201);
      await api().get(`${V}/internal/farms/${f.body.id}/managers`).expect(403);
      const r = await api().get(`${V}/internal/farms/${f.body.id}/managers`).set('x-internal-key', 'cle-de-test-interne-0123456789').expect(200);
      expect(r.body).toEqual({ ownerId: owner, managerIds: [owner, sup.userId] });
      await api().get(`${V}/internal/farms/${randomUUID()}/managers`).set('x-internal-key', 'cle-de-test-interne-0123456789').expect(404);
    });

    it('exige la rémunération et la valide', async () => {
      const f = await createFarm().expect(201);
      await addMember(f.body.id, { remuneration: undefined }).expect(400);
      await addMember(f.body.id, { remuneration: { amount: -5, period: 'MONTHLY' } }).expect(400);
      await addMember(f.body.id, { remuneration: { amount: 1000, period: 'YEARLY' } }).expect(400);
      await addMember(f.body.id, { remuneration: { amount: 0, period: 'PER_BATCH' } }).expect(201);
    });

    it('refuse le propriétaire, un doublon et un numéro invalide', async () => {
      const f = await createFarm().expect(201);
      accounts.byPhone.set('+22670999999', owner);
      expect((await addMember(f.body.id, { phone: '70999999' }).expect(409)).body.code).toBe('OWNER_CANNOT_BE_MEMBER');
      await addMember(f.body.id).expect(201);
      expect((await addMember(f.body.id).expect(409)).body.code).toBe('MEMBER_ALREADY_IN_FARM');
      expect((await addMember(f.body.id, { phone: '12' }).expect(400)).body.code).toBe('INVALID_PHONE');
    });

    it('compte les limites sur toutes les fermes du propriétaire', async () => {
      ent.set(owner, { limits: { ...PRO_LIMITS, agents: 2 } });
      const a = await createFarm('Ferme A').expect(201); const b = await createFarm('Ferme B').expect(201);
      await addMember(a.body.id, { phone: '70000001' }).expect(201);
      await addMember(b.body.id, { phone: '70000002' }).expect(201);
      const res = await addMember(b.body.id, { phone: '70000003' }).expect(422);
      expect(res.body).toMatchObject({ code: 'PLAN_LIMIT_REACHED', details: { resource: 'agents', limit: 2 } });
      expect(accounts.byPhone.size).toBe(2); // pas de compte créé pour rien
      ent.set(owner, { limits: { ...PRO_LIMITS, supervisors: 0 } });
      expect((await addMember(a.body.id, { phone: '70000004', role: 'SUPERVISOR' }).expect(422)).body.details.resource).toBe('superviseurs');
    });

    it('modifie rôle, rémunération, accès, et retire un membre', async () => {
      const f = await createFarm().expect(201);
      const m = (await addMember(f.body.id).expect(201)).body.member;
      const up = await api().patch(`${V}/farms/${f.body.id}/members/${m.id}`).set(as(owner)).send({ role: 'SUPERVISOR', remuneration: { amount: 45000, period: 'MONTHLY' }, active: false }).expect(200);
      expect(up.body).toMatchObject({ role: 'SUPERVISOR', active: false, remuneration: { amount: 45000 } });
      await api().delete(`${V}/farms/${f.body.id}/members/${m.id}`).set(as(owner)).expect(204);
      expect((await api().delete(`${V}/farms/${f.body.id}/members/${m.id}`).set(as(owner)).expect(404)).body.code).toBe('MEMBER_NOT_FOUND');
    });

    it('montre les rémunérations au propriétaire seulement', async () => {
      const f = await createFarm().expect(201);
      const sup = (await addMember(f.body.id, { name: 'Awa', phone: '70000010', role: 'SUPERVISOR' }).expect(201)).body.member;
      const agent = (await addMember(f.body.id, { name: 'Issa', phone: '70000011' }).expect(201)).body.member;
      const supList = await api().get(`${V}/farms/${f.body.id}/members`).set(as(sup.userId)).expect(200);
      expect(supList.body).toHaveLength(2);
      expect(supList.body.every((m: { remuneration?: unknown }) => m.remuneration === undefined)).toBe(true);
      const agentList = await api().get(`${V}/farms/${f.body.id}/members`).set(as(agent.userId)).expect(200);
      expect(agentList.body).toHaveLength(1);
      expect(agentList.body[0].userId).toBe(agent.userId);
      // un membre ne gère pas l'équipe
      await addMember(f.body.id, { phone: '70000012' }, sup.userId).expect(404);
    });

    it('fait apparaître la ferme chez le membre avec son rôle, et plus s\u2019il est suspendu', async () => {
      const f = await createFarm().expect(201);
      const m = (await addMember(f.body.id).expect(201)).body.member;
      const mine = await api().get(`${V}/farms`).set(as(m.userId)).expect(200);
      expect(mine.body).toEqual([expect.objectContaining({ id: f.body.id, myRole: 'AGENT' })]);
      await api().patch(`${V}/farms/${f.body.id}/members/${m.id}`).set(as(owner)).send({ active: false }).expect(200);
      expect((await api().get(`${V}/farms`).set(as(m.userId)).expect(200)).body).toEqual([]);
      await api().get(`${V}/farms/${f.body.id}`).set(as(m.userId)).expect(404);
    });
  });

  describe('lots', () => {
    it('met en place, liste, corrige, clôture et supprime un lot', async () => {
      const f = await createFarm().expect(201);
      const b = await startBatch(f.body.id).expect(201);
      expect(b.body).toMatchObject({ species: 'BROILER', initialCount: 500, status: 'ACTIVE', startedOn: '2026-12-01' });
      expect(b.body.ageDays).toBeGreaterThanOrEqual(23);
      const up = await api().patch(`${V}/farms/${f.body.id}/batches/${b.body.id}`).set(as(owner)).send({ initialCount: 480, name: 'Bande de décembre' }).expect(200);
      expect(up.body).toMatchObject({ initialCount: 480, name: 'Bande de décembre' });
      const plan = await api().patch(`${V}/farms/${f.body.id}/batches/${b.body.id}`).set(as(owner)).send({ saleDay: 42, salePrice: 2500, priceFeed: 450, priceYoung: 600 }).expect(200);
      expect(plan.body).toMatchObject({ saleDay: 42, salePrice: 2500, priceFeed: 450, priceYoung: 600 });
      await api().patch(`${V}/farms/${f.body.id}/batches/${b.body.id}`).set(as(owner)).send({ saleDay: 0 }).expect(400);
      const closed = await api().post(`${V}/farms/${f.body.id}/batches/${b.body.id}/close`).set(as(owner)).send({ closedOn: '2026-12-20' }).expect(200);
      expect(closed.body).toMatchObject({ status: 'CLOSED', closedOn: '2026-12-20', ageDays: 19 });
      expect((await api().post(`${V}/farms/${f.body.id}/batches/${b.body.id}/close`).set(as(owner)).send({}).expect(409)).body.code).toBe('BATCH_CLOSED');
      expect((await api().patch(`${V}/farms/${f.body.id}/batches/${b.body.id}`).set(as(owner)).send({ name: 'Zut' }).expect(409)).body.code).toBe('BATCH_CLOSED');
      expect((await api().get(`${V}/farms/${f.body.id}/batches?status=ACTIVE`).set(as(owner)).expect(200)).body).toEqual([]);
      await api().delete(`${V}/farms/${f.body.id}/batches/${b.body.id}`).set(as(owner)).expect(204);
      expect((await api().delete(`${V}/farms/${f.body.id}/batches/${b.body.id}`).set(as(owner)).expect(404)).body.code).toBe('BATCH_NOT_FOUND');
    });

    it('valide espèce, effectif et date', async () => {
      const f = await createFarm().expect(201);
      await startBatch(f.body.id, { species: 'COW' }).expect(400);
      await startBatch(f.body.id, { initialCount: 0 }).expect(400);
      await startBatch(f.body.id, { startedOn: 'hier' }).expect(400);
      expect((await startBatch(f.body.id, { startedOn: '2027-06-01' }).expect(400)).body.code).toBe('VALIDATION_ERROR');
    });

    it('limite les lots en cours sur toutes les fermes, et libère à la clôture', async () => {
      ent.set(owner, { limits: { ...PRO_LIMITS, batches: 1 } });
      const a = await createFarm('Ferme A').expect(201); const b = await createFarm('Ferme B').expect(201);
      const first = await startBatch(a.body.id).expect(201);
      expect((await startBatch(b.body.id).expect(422)).body).toMatchObject({ code: 'PLAN_LIMIT_REACHED', details: { resource: 'lots en cours' } });
      await api().post(`${V}/farms/${a.body.id}/batches/${first.body.id}/close`).set(as(owner)).send({}).expect(200);
      await startBatch(b.body.id).expect(201);
    });

    it('ne laisse pas un lot d\u2019une ferme être géré via une autre', async () => {
      const a = await createFarm('Ferme A').expect(201); const b = await createFarm('Ferme B').expect(201);
      const batch = await startBatch(a.body.id).expect(201);
      await api().post(`${V}/farms/${b.body.id}/batches/${batch.body.id}/close`).set(as(owner)).send({}).expect(404);
    });

    it('limite un agent à son périmètre (espèce ou lots)', async () => {
      const f = await createFarm().expect(201);
      const broiler = (await startBatch(f.body.id).expect(201)).body;
      const catfish = (await startBatch(f.body.id, { species: 'CATFISH', name: 'Bassin 1' }).expect(201)).body;
      const bySpecies = (await addMember(f.body.id, { phone: '70000021', scopeSpecies: ['CATFISH'] }).expect(201)).body.member;
      const byBatch = (await addMember(f.body.id, { phone: '70000022', scopeBatchIds: [broiler.id] }).expect(201)).body.member;
      const all = (await addMember(f.body.id, { phone: '70000023' }).expect(201)).body.member;
      const names = async (uid: string) => (await api().get(`${V}/farms/${f.body.id}/batches`).set(as(uid)).expect(200)).body.map((b: { name: string }) => b.name).sort();
      expect(await names(bySpecies.userId)).toEqual(['Bassin 1']);
      expect(await names(byBatch.userId)).toEqual(['Bande 1']);
      expect(await names(all.userId)).toEqual(['Bande 1', 'Bassin 1']);
      // un membre ne peut ni créer ni clôturer
      await api().post(`${V}/farms/${f.body.id}/batches/${catfish.id}/close`).set(as(bySpecies.userId)).send({}).expect(404);
    });
  });

  describe('contenu de la ferme', () => {
    it('donne les espèces présentes et l\u2019âge des lots pour choisir les guides', async () => {
      const f = await createFarm().expect(201);
      const empty = await api().get(`${V}/farms/${f.body.id}/content-profile`).set(as(owner)).expect(200);
      expect(empty.body).toMatchObject({ species: [], hasActiveBatches: false, batches: [] });
      await startBatch(f.body.id).expect(201);
      const closed = (await startBatch(f.body.id, { species: 'CATFISH', name: 'Vieux bassin', startedOn: '2026-10-01' }).expect(201)).body;
      await api().post(`${V}/farms/${f.body.id}/batches/${closed.id}/close`).set(as(owner)).send({ closedOn: '2026-11-01' }).expect(200);
      const p = await api().get(`${V}/farms/${f.body.id}/content-profile`).set(as(owner)).expect(200);
      expect(p.body.species).toEqual(['BROILER']);
      expect(p.body.hasActiveBatches).toBe(true);
      expect(p.body.batches).toHaveLength(2);
    });
  });

  describe('événements', () => {
    it('écrit dans l\u2019outbox, partitionnés par ferme', async () => {
      const f = await createFarm().expect(201);
      await startBatch(f.body.id).expect(201);
      await addMember(f.body.id).expect(201);
      const rows = await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } });
      expect(rows.map((r) => r.type)).toEqual(['farms.farm.created', 'farms.batch.started', 'farms.member.added']);
      expect(rows.every((r) => (r.payload as { farmId: string }).farmId === f.body.id)).toBe(true);
      expect(JSON.stringify(rows)).not.toContain('30000'); // la rémunération ne sort jamais dans les événements
    });
  });
});
