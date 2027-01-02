import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BillingEvents, FarmEvents, FinanceEvents, HealthEvents, TaskEvents } from '@elevage/contracts';
import { FakeAccounts, FakeSms, createNotificationsApp, event } from './helpers';
import { EventsConsumer } from '../src/infrastructure/consumers/events.consumer';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const V = '/api/v1';
type Role = 'NONE' | 'SUPPORT' | 'CONTENT' | 'SUPER_ADMIN' | 'FINANCE';

describe('Service notifications (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication; let prisma: PrismaService; let consumer: EventsConsumer; let accounts: FakeAccounts; let sms: FakeSms; let tokenFor: (id: string, role?: Role) => string;
  const owner = randomUUID(); const agent = randomUUID(); const other = randomUUID(); const support = randomUUID(); const editor = randomUUID(); const finance = randomUUID();
  const api = () => request(app.getHttpServer());
  const as = (id: string, role: Role = 'NONE') => ({ Authorization: `Bearer ${tokenFor(id, role)}` });
  const mine = async (id: string, q = '') => (await api().get(`${V}/notifications${q}`).set(as(id)).expect(200)).body;
  const task = (assigneeId: string, actor: string | null = owner) => event(TaskEvents.Assigned, { taskId: randomUUID(), farmId: randomUUID(), assigneeId, title: 'Nourrir le lot A', dueAt: '2026-12-30T08:00:00.000Z' }, actor);
  const verified = (ownerId: string) => event(BillingEvents.PaymentVerified, { paymentId: randomUUID(), ownerId, planId: 'pro' });

  beforeAll(async () => { ({ app, prisma, consumer, accounts, sms, tokenFor } = await createNotificationsApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "notifications"."notifications", "notifications"."announcements", "notifications"."announcement_reads", "notifications"."sms_messages", "notifications"."preferences" CASCADE');
    accounts.accounts.clear(); sms.sent = []; sms.fail = false;
    accounts.add(owner, { phone: '70111111' }); accounts.add(agent, { phone: '70222222' });
  });

  describe('événements', () => {
    it('prévient le propriétaire et les superviseurs d\u2019une tâche à valider, pas l\u2019agent qui l\u2019envoie', async () => {
      const sup = randomUUID(); accounts.add(sup, { phone: '70333333' });
      await consumer.handle(event(TaskEvents.Submitted, { taskId: randomUUID(), farmId: randomUUID(), ownerId: owner, managerIds: [owner, sup], title: 'Nourrir le lot A' }, agent));
      await consumer.handle(event(TaskEvents.PostponeRequested, { taskId: randomUUID(), farmId: randomUUID(), ownerId: owner, managerIds: [owner, sup], title: 'Nettoyer', reason: 'Pluie' }, agent));
      for (const id of [owner, sup]) expect((await mine(id)).items.map((n: { title: string }) => n.title).sort()).toEqual(['Report demandé', 'Tâche à valider']);
      expect((await mine(agent)).items).toHaveLength(0);
    });
    it('prévient l\u2019agent d\u2019une tâche assignée, jamais celui qui l\u2019a assignée à lui-même', async () => {
      await consumer.handle(task(agent));
      await consumer.handle(task(agent, agent));
      const list = await mine(agent);
      expect(list.items).toHaveLength(1);
      expect(list.items[0]).toMatchObject({ kind: 'TASK_ASSIGNED', title: 'Nouvelle tâche', read: false });
      expect(list.items[0].body).toContain('Nourrir le lot A');
      expect(sms.sent).toHaveLength(0);
    });
    it('regroupe les tâches assignées d\u2019un coup en une seule notification', async () => {
      const e1 = task(agent); const e2 = task(agent); const e3 = task(agent);
      await consumer.handle(e1); await consumer.handle(e2); await consumer.handle(e3); await consumer.handle(e2);
      const list = await mine(agent);
      expect(list.items).toHaveLength(1);
      expect(list.items[0]).toMatchObject({ title: '3 nouvelles tâches', read: false });
    });
    it('ignore un événement livré deux fois', async () => {
      const e = task(agent);
      await consumer.handle(e); await consumer.handle(e);
      expect((await mine(agent)).items).toHaveLength(1);
    });
    it('prévient le propriétaire d\u2019un incident grave seulement', async () => {
      const incident = (severity: string, actor: string | null) => event(HealthEvents.IncidentReported, { incidentId: randomUUID(), farmId: randomUUID(), ownerId: owner, severity }, actor);
      await consumer.handle(incident('LOW', agent)); await consumer.handle(incident('HIGH', owner)); await consumer.handle(incident('HIGH', agent));
      const list = await mine(owner);
      expect(list.items).toHaveLength(1); expect(list.items[0].kind).toBe('INCIDENT_HIGH');
    });
    it('prévient une personne ajoutée à une ferme', async () => {
      await consumer.handle(event(FarmEvents.MemberAdded, { farmId: randomUUID(), userId: agent, role: 'AGENT' }, owner));
      expect((await mine(agent)).items[0].kind).toBe('ADDED_TO_FARM');
    });
    it('prévient le propriétaire d\u2019une dépense à valider, puis le superviseur de la décision', async () => {
      await consumer.handle(event(FinanceEvents.ExpenseSubmitted, { expenseId: randomUUID(), farmId: randomUUID(), ownerId: owner }, agent));
      expect((await mine(owner)).items[0]).toMatchObject({ kind: 'EXPENSE_TO_REVIEW' });
      await consumer.handle(event(FinanceEvents.ExpenseReviewed, { expenseId: randomUUID(), farmId: randomUUID(), ownerId: owner, decision: 'reject', recordedBy: agent }, owner));
      expect((await mine(agent)).items[0]).toMatchObject({ kind: 'EXPENSE_REVIEWED', title: 'Dépense rejetée' });
    });
    it('prévient un membre dont le salaire est payé, sans montant', async () => {
      await consumer.handle(event(FinanceEvents.PayrollPaid, { payrollId: randomUUID(), farmId: randomUUID(), ownerId: owner, memberUserId: agent, month: '2026-12' }, owner));
      const n = (await mine(agent)).items[0];
      expect(n.kind).toBe('PAYROLL_PAID'); expect(n.body).toContain('2026-12'); expect(n.body).not.toMatch(/\d{4,} ?F/);
    });
    it('ignore les événements qu\u2019il ne connaît pas', async () => {
      await consumer.handle(event('farms.farm.renamed', { farmId: randomUUID() }));
      expect((await mine(owner)).items).toHaveLength(0);
    });
  });

  describe('SMS', () => {
    it('envoie un SMS pour un paiement confirmé et le garde dans la boîte d\u2019envoi', async () => {
      await consumer.handle(verified(owner));
      expect(sms.sent).toEqual([{ phone: '70111111', text: expect.stringContaining('paiement confirmé') }]);
      const box = (await api().get(`${V}/notifications/admin/sms`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(box.items[0]).toMatchObject({ userId: owner, status: 'SENT', provider: 'fake', phone: '70111111', kind: 'PAYMENT_VERIFIED' });
      expect((await mine(owner)).items[0].kind).toBe('PAYMENT_VERIFIED');
    });
    it('envoie le SMS une seule fois même si l\u2019événement revient', async () => {
      const e = verified(owner);
      await consumer.handle(e); await consumer.handle(e);
      expect(sms.sent).toHaveLength(1);
    });
    it('respecte la préférence « pas de SMS » mais garde la notification', async () => {
      expect((await api().get(`${V}/notifications/preferences`).set(as(owner)).expect(200)).body).toEqual({ sms: true });
      expect((await api().put(`${V}/notifications/preferences`).set(as(owner)).send({ sms: false }).expect(200)).body).toEqual({ sms: false });
      await api().put(`${V}/notifications/preferences`).set(as(owner)).send({ sms: 'non' }).expect(400);
      await consumer.handle(verified(owner));
      expect(sms.sent).toHaveLength(0);
      expect((await mine(owner)).items).toHaveLength(1);
      const box = (await api().get(`${V}/notifications/admin/sms?status=SKIPPED`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(box.items).toHaveLength(1); expect(box.items[0].error).toContain('désactivés');
    });
    it('note l\u2019échec du fournisseur sans perdre la notification', async () => {
      sms.fail = true;
      await consumer.handle(verified(owner));
      expect((await mine(owner)).items).toHaveLength(1);
      const box = (await api().get(`${V}/notifications/admin/sms?status=FAILED`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(box.items[0].error).toBe('Fournisseur indisponible');
    });
    it('ne SMS pas un compte introuvable ou bloqué', async () => {
      const ghost = randomUUID(); const blocked = randomUUID(); accounts.add(blocked, { active: false });
      await consumer.handle(verified(ghost)); await consumer.handle(verified(blocked));
      expect(sms.sent).toHaveLength(0);
      const box = (await api().get(`${V}/notifications/admin/sms?status=SKIPPED`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(box.items).toHaveLength(2);
    });
    it('réserve la boîte d\u2019envoi au support', async () => {
      await api().get(`${V}/notifications/admin/sms`).set(as(owner)).expect(403);
      await api().get(`${V}/notifications/admin/sms`).set(as(editor, 'CONTENT')).expect(403);
      await api().get(`${V}/notifications/admin/sms`).set(as(finance, 'FINANCE')).expect(403);
      await api().get(`${V}/notifications/admin/sms`).set(as(support, 'SUPPORT')).expect(200);
    });
  });

  describe('ma boîte de réception', () => {
    it('liste, compte, marque lu, supprime : seulement les miennes', async () => {
      await consumer.handle(verified(agent)); await consumer.handle(verified(agent)); await consumer.handle(verified(other));
      const list = await mine(agent);
      expect(list.items).toHaveLength(2);
      expect((await api().get(`${V}/notifications/unread-count`).set(as(agent)).expect(200)).body).toEqual({ notifications: 2, announcements: 0, total: 2 });
      const [first, second] = list.items;
      const foreign = (await mine(other)).items[0];
      await api().post(`${V}/notifications/${foreign.id}/read`).set(as(agent)).expect(404);
      await api().delete(`${V}/notifications/${foreign.id}`).set(as(agent)).expect(404);
      const read = (await api().post(`${V}/notifications/${first.id}/read`).set(as(agent)).expect(200)).body;
      expect(read).toMatchObject({ id: first.id, read: true }); expect(read.readAt).toBeTruthy();
      expect((await mine(agent, '?unread=true')).items.map((n: { id: string }) => n.id)).toEqual([second.id]);
      await api().delete(`${V}/notifications/${second.id}`).set(as(agent)).expect(204);
      expect((await mine(agent)).items).toHaveLength(1);
      await api().post(`${V}/notifications/${randomUUID()}/read`).set(as(agent)).expect(404);
      await api().get(`${V}/notifications`).expect(401);
    });
    it('marque tout comme lu', async () => {
      for (let i = 0; i < 3; i++) await consumer.handle(verified(agent));
      expect((await api().post(`${V}/notifications/read-all`).set(as(agent)).expect(200)).body).toEqual({ updated: 3 });
      expect((await api().post(`${V}/notifications/read-all`).set(as(agent)).expect(200)).body).toEqual({ updated: 0 });
      expect((await mine(agent, '?unread=true')).items).toHaveLength(0);
    });
    it('pagine', async () => {
      for (let i = 0; i < 5; i++) await consumer.handle(verified(agent));
      const p = await mine(agent, '?page=2&pageSize=2');
      expect(p.items).toHaveLength(2); expect(p.meta).toMatchObject({ page: 2, pageSize: 2, total: 5, totalPages: 3 });
    });
  });

  describe('annonces d\u2019Open Numeric', () => {
    const create = (over: Record<string, unknown> = {}, who = as(editor, 'CONTENT')) => api().post(`${V}/notifications/admin/announcements`).set(who).send({ title: 'Maintenance dimanche', body: 'Le service sera indisponible dimanche de 2h à 3h.', level: 'WARNING', ...over });
    it('est réservée au support et au contenu', async () => {
      await create({}, as(owner)).expect(403);
      await create({}, as(finance, 'FINANCE')).expect(403);
      await create({}, as(support, 'SUPPORT')).expect(201);
      await create({}, as(editor, 'CONTENT')).expect(201);
    });
    it('garde le type et le public visé, avec des valeurs par défaut', async () => {
      const d = (await create().expect(201)).body;
      expect(d).toMatchObject({ kind: 'INFO', audience: 'ALL' });
      const m = (await create({ kind: 'MAINTENANCE', audience: 'AGENT' }).expect(201)).body;
      expect(m).toMatchObject({ kind: 'MAINTENANCE', audience: 'AGENT' });
      const u = (await api().patch(`${V}/notifications/admin/announcements/${m.id}`).set(as(editor, 'CONTENT')).send({ kind: 'FIRE', audience: 'ADMIN' }).expect(200)).body;
      expect(u).toMatchObject({ kind: 'FIRE', audience: 'ADMIN' });
      await create({ kind: 'AUTRE' }).expect(400); await create({ audience: 'TOUS' }).expect(400);
      expect((await api().get(`${V}/notifications/announcements`).set(as(owner)).expect(200)).body.every((a: { kind: string; audience: string }) => a.kind && a.audience)).toBe(true);
    });
    it('valide', async () => {
      await create({ title: 'ab' }).expect(400);
      await create({ level: 'ROUGE' }).expect(400);
      await create({ startsAt: 'hier' }).expect(400);
      await create({ startsAt: '2026-12-31T00:00:00.000Z', endsAt: '2026-12-30T00:00:00.000Z' }).expect(400);
    });
    it('s\u2019affiche à tous pendant sa période et peut être lue', async () => {
      const now = Date.now(); const iso = (ms: number) => new Date(now + ms).toISOString();
      const live = (await create().expect(201)).body;
      await create({ title: 'Annonce passée', startsAt: iso(-7200_000), endsAt: iso(-3600_000) }).expect(201);
      await create({ title: 'Annonce future', startsAt: iso(3600_000) }).expect(201);
      const seen = (await api().get(`${V}/notifications/announcements`).set(as(owner)).expect(200)).body;
      expect(seen).toHaveLength(1); expect(seen[0]).toMatchObject({ id: live.id, level: 'WARNING', read: false, active: true });
      expect((await api().get(`${V}/notifications/unread-count`).set(as(owner)).expect(200)).body).toEqual({ notifications: 0, announcements: 1, total: 1 });
      await api().post(`${V}/notifications/announcements/${live.id}/read`).set(as(owner)).expect(204);
      await api().post(`${V}/notifications/announcements/${live.id}/read`).set(as(owner)).expect(204);
      expect((await api().get(`${V}/notifications/announcements`).set(as(owner)).expect(200)).body[0].read).toBe(true);
      expect((await api().get(`${V}/notifications/announcements`).set(as(agent)).expect(200)).body[0].read).toBe(false);
      await api().post(`${V}/notifications/announcements/${randomUUID()}/read`).set(as(owner)).expect(404);
      const all = (await api().get(`${V}/notifications/admin/announcements`).set(as(support, 'SUPPORT')).expect(200)).body;
      expect(all.items).toHaveLength(3);
    });
    it('se modifie et se supprime', async () => {
      const a = (await create().expect(201)).body;
      const up = (await api().patch(`${V}/notifications/admin/announcements/${a.id}`).set(as(editor, 'CONTENT')).send({ title: 'Maintenance reportée', level: 'INFO', startsAt: new Date(Date.now() - 7200_000).toISOString(), endsAt: new Date(Date.now() - 3600_000).toISOString() }).expect(200)).body;
      expect(up).toMatchObject({ title: 'Maintenance reportée', level: 'INFO', active: false });
      expect((await api().get(`${V}/notifications/announcements`).set(as(owner)).expect(200)).body).toHaveLength(0);
      await api().patch(`${V}/notifications/admin/announcements/${a.id}`).set(as(owner)).send({ title: 'Piratée' }).expect(403);
      await api().delete(`${V}/notifications/admin/announcements/${a.id}`).set(as(owner)).expect(403);
      await api().delete(`${V}/notifications/admin/announcements/${a.id}`).set(as(editor, 'CONTENT')).expect(204);
      await api().patch(`${V}/notifications/admin/announcements/${a.id}`).set(as(editor, 'CONTENT')).send({ title: 'Encore' }).expect(404);
    });
  });
});
