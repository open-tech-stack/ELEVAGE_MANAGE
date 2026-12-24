import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PlatformRole } from '@elevage/contracts';
import { ScanExpirationsUseCase } from '../src/application/use-cases/subscription.use-cases';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { INTERNAL_KEY, createBillingApp, resetDatabase } from './helpers';

const V = '/api/v1';

describe('Service billing (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication; let prisma: PrismaService; let tokenFor: (id: string, role?: PlatformRole) => string;
  const api = () => request(app.getHttpServer());
  const owner = randomUUID(); const owner2 = randomUUID(); const staff = randomUUID();
  const ownerAuth = (id = owner) => ({ Authorization: `Bearer ${tokenFor(id)}` });
  const financeAuth = () => ({ Authorization: `Bearer ${tokenFor(staff, PlatformRole.Finance)}` });
  const supportAuth = () => ({ Authorization: `Bearer ${tokenFor(staff, PlatformRole.Support)}` });

  const declare = (over: Record<string, unknown> = {}, id = owner) =>
    api().post(`${V}/payments/declarations`).set(ownerAuth(id)).send({ planId: 'standard', months: 1, payerNumber: '70123456', amount: 5000, ...over });
  const verify = (paymentId: string, over: Record<string, unknown> = {}) =>
    api().post(`${V}/payments/${paymentId}/verify`).set(financeAuth()).send({ receivedAmount: 5000, receivedReference: `OM-${randomUUID().slice(0, 8)}`, ...over });

  beforeAll(async () => { ({ app, prisma, tokenFor } = await createBillingApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetDatabase(prisma, app); });

  describe('catalogue', () => {
    it('affiche les formules sans connexion, avec les prix du frontend', async () => {
      const res = await api().get(`${V}/plans`).expect(200);
      expect(res.body.map((p: { id: string; priceMonthly: number }) => [p.id, p.priceMonthly])).toEqual([['discovery', 0], ['standard', 5000], ['pro', 12000], ['business', 30000]]);
      expect(res.body[1].features).not.toContain('payroll');
    });

    it('donne le devis avec le code USSD prêt à composer', async () => {
      const res = await api().get(`${V}/payments/quote?planId=pro&months=3`).set(ownerAuth()).expect(200);
      expect(res.body.amount).toBe(36000);
      expect(res.body.method.ussd).toBe('*144*10*65033742*36000#');
    });

    it('réserve la modification des formules à la finance', async () => {
      const body = { name: 'Pro+', priceMonthly: 15000, limits: { farms: 3, supervisors: 4, agents: 12, batches: 12, aiQuota: 250 }, features: ['assistant'] };
      await api().put(`${V}/plans/pro-plus`).set(ownerAuth()).send(body).expect(403);
      await api().put(`${V}/plans/pro-plus`).set(supportAuth()).send(body).expect(403);
      await api().put(`${V}/plans/pro-plus`).set(financeAuth()).send(body).expect(200);
      const all = await api().get(`${V}/plans/all`).set(financeAuth()).expect(200);
      expect(all.body.some((p: { id: string }) => p.id === 'pro-plus')).toBe(true);
    });
  });

  describe('parcours du propriétaire', () => {
    it('part de NONE, passe en attente après déclaration, puis active après vérification', async () => {
      let me = await api().get(`${V}/subscriptions/me`).set(ownerAuth()).expect(200);
      expect(me.body).toMatchObject({ state: 'NONE', locked: true, next: 'choose-plan' });

      const decl = await declare().expect(201);
      expect(decl.body).toMatchObject({ status: 'SUBMITTED', intent: 'NEW', expectedAmount: 5000, payerNumber: '+22670123456' });
      me = await api().get(`${V}/subscriptions/me`).set(ownerAuth()).expect(200);
      expect(me.body).toMatchObject({ state: 'PENDING', locked: true, next: 'wait-verification' });
      expect(me.body.pendingPayment.id).toBe(decl.body.id);

      const done = await verify(decl.body.id, { receivedFrom: '70123456' }).expect(200);
      expect(done.body.payment.status).toBe('VERIFIED');
      expect(done.body.subscription).toMatchObject({ status: 'ACTIVE', locked: false });
      expect(done.body.subscription.daysLeft).toBe(30);

      me = await api().get(`${V}/subscriptions/me`).set(ownerAuth()).expect(200);
      expect(me.body).toMatchObject({ state: 'ACTIVE', locked: false, next: 'create-farm' });
      expect(me.body.subscription.history[0].type).toBe('activated');
    });

    it('refuse un montant différent du devis', async () => {
      const res = await declare({ amount: 4000 }).expect(422);
      expect(res.body.code).toBe('AMOUNT_MISMATCH');
    });

    it('refuse un moyen non disponible en libre-service et une formule inconnue', async () => {
      expect((await declare({ method: 'CASH' }).expect(400)).body.code).toBe('PAYMENT_METHOD_UNAVAILABLE');
      expect((await declare({ planId: 'nope' }).expect(404)).body.code).toBe('PLAN_NOT_FOUND');
    });

    it('n\u2019accepte qu\u2019une déclaration en attente à la fois, et permet de la retirer', async () => {
      const first = await declare().expect(201);
      expect((await declare().expect(409)).body.code).toBe('PAYMENT_ALREADY_PENDING');
      await api().delete(`${V}/payments/declarations/${first.body.id}`).set(ownerAuth()).expect(204);
      await api().delete(`${V}/payments/declarations/${first.body.id}`).set(ownerAuth()).expect(409);
      await declare().expect(201);
    });

    it('ne laisse pas un autre propriétaire retirer ma déclaration', async () => {
      const d = await declare().expect(201);
      await api().delete(`${V}/payments/declarations/${d.body.id}`).set(ownerAuth(owner2)).expect(404);
    });

    it('après un rejet, montre le motif et permet de redéclarer', async () => {
      const d = await declare().expect(201);
      await api().post(`${V}/payments/${d.body.id}/reject`).set(financeAuth()).send({ reason: 'Aucun dépôt reçu' }).expect(200);
      const me = await api().get(`${V}/subscriptions/me`).set(ownerAuth()).expect(200);
      expect(me.body).toMatchObject({ state: 'NONE', next: 'choose-plan' });
      expect(me.body.lastRejectedPayment.rejectionReason).toBe('Aucun dépôt reçu');
      await declare().expect(201);
    });

    it('active la formule gratuite une seule fois, sans paiement', async () => {
      const res = await api().post(`${V}/payments/free-plan`).set(ownerAuth()).send({ planId: 'discovery' }).expect(201);
      expect(res.body).toMatchObject({ status: 'ACTIVE', locked: false });
      expect((await api().post(`${V}/payments/free-plan`).set(ownerAuth()).send({ planId: 'discovery' }).expect(409)).body.code).toBe('INVALID_SUBSCRIPTION_STATE');
      expect((await api().post(`${V}/payments/free-plan`).set(ownerAuth(owner2)).send({ planId: 'standard' }).expect(400)).body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('vérification par Open Numeric', () => {
    it('refuse un montant reçu différent', async () => {
      const d = await declare().expect(201);
      expect((await verify(d.body.id, { receivedAmount: 4500 }).expect(422)).body.code).toBe('AMOUNT_MISMATCH');
    });

    it('refuse une référence de transaction déjà utilisée', async () => {
      const a = await declare().expect(201);
      await verify(a.body.id, { receivedReference: 'MP-0001' }).expect(200);
      const b = await declare({}, owner2).expect(201);
      expect((await verify(b.body.id, { receivedReference: 'MP-0001' }).expect(409)).body.code).toBe('REFERENCE_ALREADY_USED');
    });

    it('ne vérifie pas deux fois le même paiement', async () => {
      const d = await declare().expect(201);
      await verify(d.body.id).expect(200);
      expect((await verify(d.body.id).expect(409)).body.code).toBe('PAYMENT_NOT_PENDING');
    });

    it('réserve vérification et rejet à la finance ; le support peut seulement consulter', async () => {
      const d = await declare().expect(201);
      await api().post(`${V}/payments/${d.body.id}/verify`).set(ownerAuth()).send({ receivedAmount: 5000, receivedReference: 'X-1234' }).expect(403);
      await api().post(`${V}/payments/${d.body.id}/verify`).set(supportAuth()).send({ receivedAmount: 5000, receivedReference: 'X-1234' }).expect(403);
      const list = await api().get(`${V}/payments?status=SUBMITTED`).set(supportAuth()).expect(200);
      expect(list.body.items).toHaveLength(1);
      await api().get(`${V}/payments`).set(ownerAuth()).expect(403);
    });

    it('renouvelle en ajoutant la durée à la fin actuelle', async () => {
      const a = await declare().expect(201);
      await verify(a.body.id).expect(200);
      const b = await declare({ months: 2, amount: 10000 }).expect(201);
      expect(b.body.intent).toBe('RENEW');
      const done = await verify(b.body.id, { receivedAmount: 10000 }).expect(200);
      expect(done.body.subscription.daysLeft).toBe(90);
    });

    it('change de formule quand le propriétaire paie une autre formule', async () => {
      await verify((await declare().expect(201)).body.id).expect(200);
      const d = await declare({ planId: 'pro', amount: 12000 }).expect(201);
      expect(d.body.intent).toBe('CHANGE');
      const done = await verify(d.body.id, { receivedAmount: 12000 }).expect(200);
      expect(done.body.subscription.plan.id).toBe('pro');
    });

    it('fige le montant attendu même si le prix change ensuite', async () => {
      const d = await declare().expect(201);
      await api().put(`${V}/plans/standard`).set(financeAuth()).send({ name: 'Standard', priceMonthly: 6000, limits: { farms: 1, supervisors: 1, agents: 3, batches: 3, aiQuota: 60 }, features: ['assistant'] }).expect(200);
      await verify(d.body.id).expect(200);
    });
  });

  describe('espèces et gestion de l\u2019abonnement', () => {
    it('active tout de suite un paiement en espèces', async () => {
      const res = await api().post(`${V}/payments/manual`).set(financeAuth()).send({ ownerId: owner, planId: 'pro', months: 1, method: 'CASH', reference: 'REÇU-12' }).expect(201);
      expect(res.body.payment).toMatchObject({ status: 'VERIFIED', method: 'CASH', receivedAmount: 12000 });
      expect(res.body.subscription.status).toBe('ACTIVE');
    });

    it('prolonge, suspend, reprend et résilie avec historique', async () => {
      await api().post(`${V}/payments/manual`).set(financeAuth()).send({ ownerId: owner, planId: 'standard', months: 1, method: 'CASH' }).expect(201);
      const act = (path: string, body: object = {}) => api().post(`${V}/subscriptions/owners/${owner}/${path}`).set(financeAuth()).send(body);
      expect((await act('extend', { days: 10, note: 'geste' }).expect(200)).body.daysLeft).toBe(40);
      const sus = await act('suspend', { reason: 'Paiement contesté' }).expect(200);
      expect(sus.body).toMatchObject({ status: 'SUSPENDED', locked: true });
      expect((await declare().expect(409)).body.code).toBe('INVALID_SUBSCRIPTION_STATE');
      expect((await api().get(`${V}/subscriptions/me`).set(ownerAuth()).expect(200)).body.next).toBe('contact-support');
      await act('resume').expect(200);
      await act('terminate', { reason: 'Demande du client' }).expect(200);
      const one = await api().get(`${V}/subscriptions/owners/${owner}`).set(supportAuth()).expect(200);
      expect(one.body.history.map((h: { type: string }) => h.type)).toEqual(['terminated', 'resumed', 'suspended', 'extended', 'activated']);
    });

    it('liste les abonnements avec filtre d\u2019état', async () => {
      await api().post(`${V}/payments/manual`).set(financeAuth()).send({ ownerId: owner, planId: 'standard', months: 1 }).expect(201);
      expect((await api().get(`${V}/subscriptions?status=ACTIVE`).set(financeAuth()).expect(200)).body.meta.total).toBe(1);
      expect((await api().get(`${V}/subscriptions?status=EXPIRED`).set(financeAuth()).expect(200)).body.meta.total).toBe(0);
    });
  });

  describe('échéances', () => {
    it('expire un abonnement échu, verrouille, et n\u2019envoie qu\u2019un seul événement', async () => {
      await api().post(`${V}/payments/manual`).set(financeAuth()).send({ ownerId: owner, planId: 'standard', months: 1 }).expect(201);
      await prisma.subscription.updateMany({ where: { ownerId: owner }, data: { endsAt: new Date(Date.now() - 1000) } });
      // verrouillé dès l'échéance, avant même le contrôle périodique
      expect((await api().get(`${V}/subscriptions/me`).set(ownerAuth()).expect(200)).body).toMatchObject({ state: 'EXPIRED', locked: true, next: 'renew' });
      const scan = app.get(ScanExpirationsUseCase);
      expect(await scan.execute()).toBe(1);
      expect(await scan.execute()).toBe(0);
      expect(await prisma.outboxEvent.count({ where: { type: 'billing.subscription.expired' } })).toBe(1);
      // un renouvellement rouvre l'accès
      const d = await declare().expect(201);
      expect(d.body.intent).toBe('RENEW');
      const done = await verify(d.body.id).expect(200);
      expect(done.body.subscription).toMatchObject({ status: 'ACTIVE', locked: false, daysLeft: 30 });
    });

    it('prévient une seule fois avant l\u2019échéance', async () => {
      await api().post(`${V}/payments/manual`).set(financeAuth()).send({ ownerId: owner, planId: 'standard', months: 1 }).expect(201);
      await prisma.subscription.updateMany({ where: { ownerId: owner }, data: { endsAt: new Date(Date.now() + 5 * 86_400_000) } });
      const scan = app.get(ScanExpirationsUseCase);
      expect(await scan.execute()).toBe(1);
      expect(await scan.execute()).toBe(0);
      expect(await prisma.outboxEvent.count({ where: { type: 'billing.subscription.expiring' } })).toBe(1);
    });
  });

  describe('service à service', () => {
    it('donne les droits d\u2019un propriétaire avec la clé de service seulement', async () => {
      await api().get(`${V}/internal/entitlements/${owner}`).expect(403);
      await api().get(`${V}/internal/entitlements/${owner}`).set('x-internal-key', 'mauvaise-cle-0123456789').expect(403);
      const none = await api().get(`${V}/internal/entitlements/${owner}`).set('x-internal-key', INTERNAL_KEY).expect(200);
      expect(none.body).toMatchObject({ state: 'NONE', locked: true, plan: null });
      await declare().expect(201);
      expect((await api().get(`${V}/internal/entitlements/${owner}`).set('x-internal-key', INTERNAL_KEY)).body.state).toBe('PENDING');
      await api().post(`${V}/payments/manual`).set(financeAuth()).send({ ownerId: owner2, planId: 'pro', months: 1 }).expect(201);
      const ok = await api().get(`${V}/internal/entitlements/${owner2}`).set('x-internal-key', INTERNAL_KEY).expect(200);
      expect(ok.body).toMatchObject({ state: 'ACTIVE', locked: false, plan: { id: 'pro', limits: { farms: 2, agents: 10 } } });
      expect(ok.body.plan.features).toContain('payroll');
    });
  });

  describe('événements', () => {
    it('écrit les événements dans l\u2019outbox, dans la même transaction', async () => {
      const d = await declare().expect(201);
      await verify(d.body.id).expect(200);
      const types = (await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } })).map((e) => e.type);
      expect(types).toEqual(['billing.payment.submitted', 'billing.payment.verified', 'billing.subscription.changed']);
    });
  });

  it('refuse toute route sans jeton, sauf les formules et la santé', async () => {
    await api().get(`${V}/subscriptions/me`).expect(401);
    await api().get(`${V}/plans`).expect(200);
    await api().get('/health/live').expect(200);
  });
});
