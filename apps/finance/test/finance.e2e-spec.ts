import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FarmEvents } from '@elevage/contracts';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { FakeEntitlements, FakeFarms, FakeWithdrawals, createFinanceApp } from './helpers';

const V = '/api/v1';
const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const thisMonth = day().slice(0, 7);

describe('Service finance (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication; let prisma: PrismaService; let ent: FakeEntitlements; let farms: FakeFarms; let wd: FakeWithdrawals; let tokenFor: (id: string) => string; let consumer: Awaited<ReturnType<typeof createFinanceApp>>['consumer'];
  const owner = randomUUID(); const sup = randomUUID(); const agent = randomUUID(); const agent2 = randomUUID(); const stranger = randomUUID();
  const batch = randomUUID(); const batch2 = randomUUID();
  let farm: string;
  const api = () => request(app.getHttpServer());
  const as = (id: string) => ({ Authorization: `Bearer ${tokenFor(id)}` });
  const expense = (over: Record<string, unknown> = {}, id = owner) => api().post(`${V}/finance/expenses`).set(as(id)).send({ farmId: farm, category: 'FEED', label: 'Sacs d\u2019aliment', amount: 25000, ...over });
  const sale = (over: Record<string, unknown> = {}, id = owner) => api().post(`${V}/finance/sales`).set(as(id)).send({ farmId: farm, kind: 'ANIMALS', label: 'Poulets de chair', quantity: 40, unitPrice: 3500, ...over });

  beforeAll(async () => { ({ app, prisma, entitlements: ent, farms, withdrawals: wd, tokenFor, consumer } = await createFinanceApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "finance"."expenses", "finance"."sales", "finance"."payroll", "finance"."outbox_events"');
    ent.locked.clear(); ent.missing.clear(); wd.items = []; wd.down = false; farms.farms.clear();
    farm = farms.add(owner, [
      { userId: sup, name: 'Awa', role: 'SUPERVISOR', pay: { amount: 60000, period: 'MONTHLY' } },
      { userId: agent, name: 'Issa', role: 'AGENT', pay: { amount: 5000, period: 'WEEKLY' } },
      { userId: agent2, name: 'Moussa', role: 'AGENT', pay: { amount: 2000, period: 'DAILY' } },
    ], [{ id: batch, name: 'Lot chair 1', initialCount: 100, active: true }, { id: batch2, name: 'Lot silures', initialCount: 200, active: true }]);
  });

  describe('accès et abonnement', () => {
    it('réserve les finances au propriétaire', async () => {
      expect((await expense({}, agent).expect(403)).body.code).toBe('FINANCE_NOT_ALLOWED');
      for (const id of [sup, agent]) {
        expect((await sale({}, id).expect(403)).body.code).toBe('FINANCE_NOT_ALLOWED');
        await api().get(`${V}/finance/summary?farmId=${farm}`).set(as(id)).expect(403);
        await api().get(`${V}/finance/payroll?farmId=${farm}`).set(as(id)).expect(403);
      }
      expect((await expense({}, stranger).expect(404)).body.code).toBe('FARM_NOT_FOUND');
      await api().post(`${V}/finance/expenses`).send({}).expect(401);
    });
    it('donne aux membres les animaux vendus par lot, sans montant', async () => {
      await sale({ batchId: batch, quantity: 40 }).expect(201); await sale({ batchId: batch, quantity: 10 }).expect(201); await sale({ batchId: batch2, kind: 'BYPRODUCT', quantity: 5 }).expect(201);
      const r = (await api().get(`${V}/finance/sold-animals`).query({ farmId: farm }).set(as(agent)).expect(200)).body;
      expect(r.batches).toEqual([{ batchId: batch, sold: 50 }]);
      await api().get(`${V}/finance/sold-animals`).query({ farmId: farm }).set(as(stranger)).expect(404);
    });
    it('cache les enregistrements d\u2019une autre ferme', async () => {
      const e = (await expense().expect(201)).body;
      await api().patch(`${V}/finance/expenses/${e.id}`).set(as(stranger)).send({ amount: 1 }).expect(404);
      await api().delete(`${V}/finance/expenses/${e.id}`).set(as(sup)).expect(404);
    });
    it('refuse d\u2019écrire quand l\u2019abonnement est verrouillé, mais laisse lire', async () => {
      const e = (await expense().expect(201)).body;
      ent.locked.add(owner);
      expect((await expense().expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      expect((await sale().expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      expect((await api().delete(`${V}/finance/expenses/${e.id}`).set(as(owner)).expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      await api().get(`${V}/finance/expenses?farmId=${farm}`).set(as(owner)).expect(200);
      await api().get(`${V}/finance/summary?farmId=${farm}`).set(as(owner)).expect(200);
    });
    it('exige la fonction de la formule pour écrire', async () => {
      ent.missing.set(owner, ['finance']);
      expect((await expense().expect(403)).body).toMatchObject({ code: 'FEATURE_NOT_INCLUDED', details: { feature: 'finance' } });
      await api().get(`${V}/finance/expenses?farmId=${farm}`).set(as(owner)).expect(200);
      ent.missing.set(owner, ['payroll']);
      await expense().expect(201);
      expect((await api().get(`${V}/finance/payroll/proposal?farmId=${farm}&month=${thisMonth}`).set(as(owner)).expect(403)).body.code).toBe('FEATURE_NOT_INCLUDED');
    });
  });

  describe('dépenses', () => {
    it('enregistre, filtre, corrige et supprime', async () => {
      const a = (await expense({ batchId: batch, note: 'Marché' }).expect(201)).body;
      expect(a).toMatchObject({ category: 'FEED', amount: 25000, spentOn: day(), batchId: batch, recordedBy: owner });
      await expense({ category: 'HEALTH', label: 'Visite', amount: 8000, spentOn: day(-40) }).expect(201);
      expect((await api().get(`${V}/finance/expenses?farmId=${farm}&category=HEALTH`).set(as(owner)).expect(200)).body.meta.total).toBe(1);
      expect((await api().get(`${V}/finance/expenses?farmId=${farm}&from=${day(-5)}`).set(as(owner)).expect(200)).body.items.map((x: { id: string }) => x.id)).toEqual([a.id]);
      expect((await api().patch(`${V}/finance/expenses/${a.id}`).set(as(owner)).send({ amount: 30000, label: 'Aliment corrigé' }).expect(200)).body).toMatchObject({ amount: 30000, label: 'Aliment corrigé' });
      await api().delete(`${V}/finance/expenses/${a.id}`).set(as(owner)).expect(204);
      await api().delete(`${V}/finance/expenses/${a.id}`).set(as(owner)).expect(404);
    });
    it('un superviseur propose, le propriétaire valide ou rejette, et seul le validé compte', async () => {
      const mine = (await expense({ amount: 12000, label: 'Ampoules' }, sup).expect(201)).body;
      expect(mine).toMatchObject({ status: 'PENDING', recordedBy: sup, validatedBy: null, paid: 12000 });
      const ownerOne = (await expense({ amount: 5000 }).expect(201)).body;
      expect(ownerOne).toMatchObject({ status: 'VALIDATED', validatedBy: owner });
      // le superviseur ne voit que ses propositions ; le propriétaire voit tout
      expect((await api().get(`${V}/finance/expenses?farmId=${farm}`).set(as(sup)).expect(200)).body.items.map((x: { id: string }) => x.id)).toEqual([mine.id]);
      expect((await api().get(`${V}/finance/expenses?farmId=${farm}`).set(as(owner)).expect(200)).body.meta.total).toBe(2);
      expect((await api().get(`${V}/finance/expenses?farmId=${farm}&status=PENDING`).set(as(owner)).expect(200)).body.meta.total).toBe(1);
      // il ne peut ni corriger, ni supprimer, ni trancher
      await api().patch(`${V}/finance/expenses/${mine.id}`).set(as(sup)).send({ amount: 1 }).expect(404);
      await api().post(`${V}/finance/expenses/${mine.id}/review`).set(as(sup)).send({ decision: 'approve' }).expect(404);
      // en attente : hors bilan
      expect((await api().get(`${V}/finance/summary?farmId=${farm}`).set(as(owner)).expect(200)).body.expenses).toBe(5000);
      expect((await api().post(`${V}/finance/expenses/${mine.id}/review`).set(as(owner)).send({ decision: 'approve' }).expect(200)).body).toMatchObject({ status: 'VALIDATED', validatedBy: owner });
      expect((await api().post(`${V}/finance/expenses/${mine.id}/review`).set(as(owner)).send({ decision: 'reject' }).expect(409)).body.code).toBe('EXPENSE_NOT_PENDING');
      expect((await api().get(`${V}/finance/summary?farmId=${farm}`).set(as(owner)).expect(200)).body.expenses).toBe(17000);
      const bad = (await expense({ amount: 3000 }, sup).expect(201)).body;
      await api().post(`${V}/finance/expenses/${bad.id}/review`).set(as(owner)).send({ decision: 'reject' }).expect(200);
      expect((await api().get(`${V}/finance/summary?farmId=${farm}`).set(as(owner)).expect(200)).body.expenses).toBe(17000);
      await api().post(`${V}/finance/expenses/${bad.id}/review`).set(as(owner)).send({ decision: 'maybe' }).expect(400);
      // événements sans montant
      const types = (await prisma.outboxEvent.findMany()).map((e) => e.type);
      expect(types).toEqual(expect.arrayContaining(['finance.expense.submitted', 'finance.expense.reviewed']));
    });
    it('gère la part payée', async () => {
      const e = (await expense({ amount: 10000, paid: 4000 }).expect(201)).body;
      expect(e.paid).toBe(4000);
      expect((await api().patch(`${V}/finance/expenses/${e.id}`).set(as(owner)).send({ paid: 10000 }).expect(200)).body.paid).toBe(10000);
      await api().patch(`${V}/finance/expenses/${e.id}`).set(as(owner)).send({ paid: 10001 }).expect(400);
      await expense({ amount: 1000, paid: 2000 }).expect(400);
    });
    it('valide les montants, dates et lots', async () => {
      await expense({ amount: 0 }).expect(400);
      await expense({ amount: 12.5 }).expect(400);
      await expense({ amount: 3_000_000_000 }).expect(400);
      await expense({ label: 'A' }).expect(400);
      await expense({ category: 'VOYAGE' }).expect(400);
      await expense({ spentOn: day(3) }).expect(400);
      await expense({ spentOn: '25/12/2026' }).expect(400);
      expect((await expense({ batchId: randomUUID() }).expect(422)).body.code).toBe('BATCH_NOT_IN_FARM');
    });
  });

  describe('ventes', () => {
    it('calcule le total et le recalcule à la correction', async () => {
      const r = (await sale({ buyerName: 'Restaurant Le Verger', batchId: batch }).expect(201)).body;
      expect(r).toMatchObject({ warnings: [], warningsChecked: true, sale: { quantity: 40, unitPrice: 3500, total: 140000, buyerName: 'Restaurant Le Verger', batchId: batch } });
      const up = (await api().patch(`${V}/finance/sales/${r.sale.id}`).set(as(owner)).send({ quantity: 50 }).expect(200)).body;
      expect(up).toMatchObject({ quantity: 50, total: 175000 });
      expect((await sale({ quantity: 1_000_000, unitPrice: 3500 }).expect(400)).body.message).toMatch(/trop élevé/);
      await sale({ quantity: 0 }).expect(400);
      await api().delete(`${V}/finance/sales/${r.sale.id}`).set(as(owner)).expect(204);
      expect((await api().get(`${V}/finance/sales?farmId=${farm}`).set(as(owner)).expect(200)).body.meta.total).toBe(0);
    });
    it('avertit d\u2019un délai d\u2019attente en cours sans bloquer la vente', async () => {
      wd.items = [{ batchId: batch, productName: 'Produit du vétérinaire', withdrawalEndsOn: day(4), daysLeft: 4 }];
      const concerned = (await sale({ batchId: batch }).expect(201)).body;
      expect(concerned.warnings).toEqual([{ code: 'WITHDRAWAL_ACTIVE', batchId: batch, productName: 'Produit du vétérinaire', withdrawalEndsOn: day(4), daysLeft: 4 }]);
      expect((await sale({ batchId: batch2 }).expect(201)).body.warnings).toEqual([]);
      expect((await sale({}).expect(201)).body.warnings).toHaveLength(1);
      expect((await sale({ kind: 'BYPRODUCT', label: 'Fumier', batchId: batch }).expect(201)).body.warnings).toEqual([]);
      expect((await api().get(`${V}/finance/sales?farmId=${farm}`).set(as(owner)).expect(200)).body.meta.total).toBe(4);
    });
    it('signale quand le carnet de santé ne répond pas', async () => {
      wd.down = true;
      const r = (await sale({ batchId: batch }).expect(201)).body;
      expect(r).toMatchObject({ warnings: [], warningsChecked: false });
    });
  });

  describe('paie', () => {
    it('propose la paie depuis les rémunérations de l\u2019équipe', async () => {
      const p = (await api().get(`${V}/finance/payroll/proposal?farmId=${farm}&month=${thisMonth}`).set(as(owner)).expect(200)).body;
      expect(p.assumptions).toEqual({ weeklyUnits: 4, dailyUnits: 26 });
      const by = Object.fromEntries(p.lines.map((l: { name: string }) => [l.name, l]));
      expect(by.Awa).toMatchObject({ period: 'MONTHLY', units: 1, suggestedAmount: 60000, alreadyCreated: false });
      expect(by.Issa).toMatchObject({ period: 'WEEKLY', units: 4, suggestedAmount: 20000 });
      expect(by.Moussa).toMatchObject({ period: 'DAILY', units: 26, suggestedAmount: 52000 });
      await api().get(`${V}/finance/payroll/proposal?farmId=${farm}&month=2026-13`).set(as(owner)).expect(400);
    });
    it('crée les lignes, interdit les doublons et les inconnus, puis paie', async () => {
      const body = { farmId: farm, month: thisMonth, entries: [{ userId: sup, amount: 60000 }, { userId: agent, amount: 18000, note: '3 semaines' }] };
      const rows = (await api().post(`${V}/finance/payroll`).set(as(owner)).send(body).expect(201)).body;
      expect(rows).toHaveLength(2); expect(rows[0]).toMatchObject({ status: 'PENDING', month: thisMonth, paidOn: null });
      const dup = await api().post(`${V}/finance/payroll`).set(as(owner)).send({ ...body, entries: [{ userId: agent2, amount: 40000 }, { userId: agent, amount: 1000 }] }).expect(409);
      expect(dup.body).toMatchObject({ code: 'PAYROLL_ALREADY_EXISTS', details: { members: ['Issa'] } });
      expect(await prisma.payroll.count()).toBe(2);
      expect((await api().post(`${V}/finance/payroll`).set(as(owner)).send({ ...body, month: '2027-01', entries: [{ userId: stranger, amount: 1000 }] }).expect(422)).body.code).toBe('MEMBER_NOT_IN_FARM');
      await api().post(`${V}/finance/payroll`).set(as(owner)).send({ ...body, month: '2027-01', entries: [{ userId: agent, amount: 1000 }, { userId: agent, amount: 2000 }] }).expect(422);
      await api().post(`${V}/finance/payroll`).set(as(owner)).send({ ...body, entries: [] }).expect(400);
      const p = (await api().get(`${V}/finance/payroll/proposal?farmId=${farm}&month=${thisMonth}`).set(as(owner)).expect(200)).body;
      expect(p.lines.filter((l: { alreadyCreated: boolean }) => l.alreadyCreated).map((l: { name: string }) => l.name).sort()).toEqual(['Awa', 'Issa']);

      const paid = (await api().post(`${V}/finance/payroll/${rows[0].id}/pay`).set(as(owner)).send({}).expect(200)).body;
      expect(paid).toMatchObject({ status: 'PAID', paidOn: day() });
      expect((await api().post(`${V}/finance/payroll/${rows[0].id}/pay`).set(as(owner)).send({}).expect(409)).body.code).toBe('PAYROLL_NOT_PENDING');
      expect((await api().delete(`${V}/finance/payroll/${rows[0].id}`).set(as(owner)).expect(409)).body.code).toBe('PAYROLL_NOT_PENDING');
      await api().delete(`${V}/finance/payroll/${rows[1].id}`).set(as(owner)).expect(204);
      expect((await api().get(`${V}/finance/payroll?farmId=${farm}&status=PAID`).set(as(owner)).expect(200)).body.meta.total).toBe(1);
      expect((await api().get(`${V}/finance/payroll?farmId=${farm}&month=${thisMonth}`).set(as(owner)).expect(200)).body.meta.total).toBe(1);
    });
    it('applique avance et prime avant paiement', async () => {
      const row = (await api().post(`${V}/finance/payroll`).set(as(owner)).send({ farmId: farm, month: thisMonth, entries: [{ userId: sup, amount: 60000 }] }).expect(201)).body[0];
      expect(row).toMatchObject({ salary: 60000, advance: 0, bonus: 0, amount: 60000 });
      expect((await api().patch(`${V}/finance/payroll/${row.id}`).set(as(owner)).send({ advance: 20000, bonus: 5000 }).expect(200)).body).toMatchObject({ salary: 60000, advance: 20000, bonus: 5000, amount: 45000 });
      expect((await api().patch(`${V}/finance/payroll/${row.id}`).set(as(owner)).send({ advance: 10000 }).expect(200)).body).toMatchObject({ advance: 10000, bonus: 5000, amount: 55000 });
      await api().patch(`${V}/finance/payroll/${row.id}`).set(as(owner)).send({ advance: 99000 }).expect(400);
      await api().patch(`${V}/finance/payroll/${row.id}`).set(as(sup)).send({ bonus: 1 }).expect(404);
      await api().post(`${V}/finance/payroll/${row.id}/pay`).set(as(owner)).send({}).expect(200);
      expect((await api().patch(`${V}/finance/payroll/${row.id}`).set(as(owner)).send({ bonus: 1 }).expect(409)).body.code).toBe('PAYROLL_NOT_PENDING');
      expect((await api().get(`${V}/finance/summary?farmId=${farm}`).set(as(owner)).expect(200)).body.payrollPaid).toBe(55000);
    });
    it('ne propose pas les membres suspendus ni ceux sans rémunération', async () => {
      const f2 = farms.add(owner, [{ userId: agent, name: 'Issa', role: 'AGENT', active: false, pay: { amount: 1000, period: 'MONTHLY' } }, { userId: agent2, name: 'Moussa', role: 'AGENT' }]);
      const p = (await api().get(`${V}/finance/payroll/proposal?farmId=${f2}&month=${thisMonth}`).set(as(owner)).expect(200)).body;
      expect(p.lines).toEqual([]);
      expect((await api().post(`${V}/finance/payroll`).set(as(owner)).send({ farmId: f2, month: thisMonth, entries: [{ userId: agent, amount: 1000 }] }).expect(422)).body.code).toBe('MEMBER_NOT_IN_FARM');
    });
  });

  describe('bilan', () => {
    it('calcule résultat et marge par lot, la paie comptant une fois payée', async () => {
      await sale({ batchId: batch }).expect(201);                                    // 140 000
      await sale({ batchId: batch2, quantity: 10, unitPrice: 2000 }).expect(201);    // 20 000
      await expense({ batchId: batch, amount: 50000 }).expect(201);
      await expense({ category: 'UTILITIES', label: 'Électricité', amount: 10000 }).expect(201);
      await expense({ amount: 99999, spentOn: day(-60) }).expect(201);              // hors période
      const rows = (await api().post(`${V}/finance/payroll`).set(as(owner)).send({ farmId: farm, month: thisMonth, entries: [{ userId: sup, amount: 60000 }, { userId: agent, amount: 20000 }] }).expect(201)).body;
      let s = (await api().get(`${V}/finance/summary?farmId=${farm}&from=${day(-30)}`).set(as(owner)).expect(200)).body;
      expect(s).toMatchObject({ revenue: 160000, salesCount: 2, expenses: 60000, payrollPaid: 0, totalCosts: 60000, profit: 100000 });
      await api().post(`${V}/finance/payroll/${rows[0].id}/pay`).set(as(owner)).send({}).expect(200);
      s = (await api().get(`${V}/finance/summary?farmId=${farm}&from=${day(-30)}&to=${day()}`).set(as(owner)).expect(200)).body;
      expect(s).toMatchObject({ payrollPaid: 60000, totalCosts: 120000, profit: 40000 });
      expect(s.expensesByCategory).toEqual([{ category: 'FEED', total: 50000 }, { category: 'UTILITIES', total: 10000 }]);
      expect(s.byBatch).toEqual([
        { batchId: batch, name: 'Lot chair 1', revenue: 140000, expenses: 50000, margin: 90000 },
        { batchId: batch2, name: 'Lot silures', revenue: 20000, expenses: 0, margin: 20000 },
        { batchId: null, name: 'Sans lot', revenue: 0, expenses: 10000, margin: -10000 },
      ]);
      const all = (await api().get(`${V}/finance/summary?farmId=${farm}&from=${day(-90)}`).set(as(owner)).expect(200)).body;
      expect(all.expenses).toBe(159999);
    });
    it('est à zéro pour une ferme vide', async () => {
      expect((await api().get(`${V}/finance/summary?farmId=${farm}`).set(as(owner)).expect(200)).body).toMatchObject({ revenue: 0, expenses: 0, payrollPaid: 0, profit: 0, byBatch: [], expensesByCategory: [] });
    });
  });

  describe('événements', () => {
    it('n\u2019écrit aucun montant dans l\u2019outbox', async () => {
      await expense({ amount: 123457, note: 'secret' }).expect(201);
      await sale({ unitPrice: 987653 }).expect(201);
      const rows = await prisma.payroll.count();
      expect(rows).toBe(0);
      const pr = (await api().post(`${V}/finance/payroll`).set(as(owner)).send({ farmId: farm, month: thisMonth, entries: [{ userId: sup, amount: 77777 }] }).expect(201)).body;
      await api().post(`${V}/finance/payroll/${pr[0].id}/pay`).set(as(owner)).send({}).expect(200);
      const events = await prisma.outboxEvent.findMany();
      expect(events.map((e) => e.type).sort()).toEqual(['finance.expense.recorded', 'finance.payroll.paid', 'finance.sale.recorded']);
      const json = JSON.stringify(events);
      for (const secret of ['123457', '987653', '77777', 'secret']) expect(json).not.toContain(secret);
    });
    it('nettoie quand la ferme est supprimée et garde l\u2019argent quand un lot l\u2019est', async () => {
      await expense({ batchId: batch }).expect(201); await sale({ batchId: batch }).expect(201);
      const ev = (type: string, payload: Record<string, unknown>) => ({ id: randomUUID(), type, version: 1, occurredAt: new Date().toISOString(), farmId: farm, actorId: null, payload });
      await consumer.handle(ev(FarmEvents.BatchDeleted, { farmId: farm, batchId: batch }));
      expect(await prisma.expense.count({ where: { batchId: null } })).toBe(1); expect(await prisma.sale.count({ where: { batchId: null } })).toBe(1);
      await consumer.handle(ev(FarmEvents.FarmDeleted, { farmId: farm }));
      expect(await prisma.expense.count()).toBe(0); expect(await prisma.sale.count()).toBe(0);
    });
  });
});
