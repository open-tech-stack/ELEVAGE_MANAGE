import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FarmEvents } from '@elevage/contracts';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { FakeEntitlements, FakeFarms, createTasksApp } from './helpers';

const V = '/api/v1';
const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

describe('Service tasks (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication; let prisma: PrismaService; let ent: FakeEntitlements; let farms: FakeFarms; let tokenFor: (id: string, plat?: string) => string; let consumer: Awaited<ReturnType<typeof createTasksApp>>['consumer'];
  const owner = randomUUID(); const sup = randomUUID(); const agent = randomUUID(); const agent2 = randomUUID(); const stranger = randomUUID();
  const batch = randomUUID();
  let farm: string;
  const api = () => request(app.getHttpServer());
  const as = (id: string) => ({ Authorization: `Bearer ${tokenFor(id)}` });
  const create = (over: Record<string, unknown> = {}, id = owner) => api().post(`${V}/tasks`).set(as(id)).send({ farmId: farm, title: 'Nourrir le lot 1', category: 'FEEDING', dueAt: hours(5), ...over });

  beforeAll(async () => { ({ app, prisma, entitlements: ent, farms, tokenFor, consumer } = await createTasksApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "tasks"."tasks", "tasks"."outbox_events"');
    ent.locked.clear(); farms.farms.clear();
    farm = farms.add(owner, [{ userId: sup, name: 'Awa', role: 'SUPERVISOR' }, { userId: agent, name: 'Issa', role: 'AGENT' }, { userId: agent2, name: 'Moussa', role: 'AGENT' }], [batch]);
  });

  describe('création et assignation', () => {
    it('donne à la console les tâches faites et la dernière activité par ferme', async () => {
      await create({ assigneeId: agent }).expect(201);
      await api().get(`${V}/tasks/platform/farm-stats`).set(as(owner)).expect(403);
      const r = await api().get(`${V}/tasks/platform/farm-stats`).set({ Authorization: `Bearer ${tokenFor(randomUUID(), 'SUPPORT')}` }).expect(200);
      expect(r.body.find((x: { farmId: string }) => x.farmId === farm)).toMatchObject({ tasksDone: 0 });
      expect(r.body.find((x: { farmId: string }) => x.farmId === farm).lastActivity).toEqual(expect.any(String));
    });
    it('crée une tâche assignée à un agent', async () => {
      const res = await create({ assigneeId: agent, batchId: batch, priority: 'HIGH', description: 'Matin' }).expect(201);
      expect(res.body).toMatchObject({ title: 'Nourrir le lot 1', status: 'TODO', priority: 'HIGH', overdue: false, assignee: { id: agent, name: 'Issa' }, batchId: batch, recurrence: 'NONE', createdBy: owner });
    });
    it('laisse un superviseur créer, mais pas un agent', async () => {
      await create({}, sup).expect(201);
      expect((await create({}, agent).expect(403)).body.code).toBe('TASK_NOT_ALLOWED');
      expect((await create({}, stranger).expect(404)).body.code).toBe('FARM_NOT_FOUND');
    });
    it('peut assigner le propriétaire, refuse un inconnu, un membre suspendu et un lot étranger', async () => {
      expect((await create({ assigneeId: owner }).expect(201)).body.assignee.id).toBe(owner);
      expect((await create({ assigneeId: stranger }).expect(422)).body.code).toBe('ASSIGNEE_NOT_IN_FARM');
      const f2 = farms.add(owner, [{ userId: agent, name: 'Issa', role: 'AGENT', active: false }]);
      expect((await create({ farmId: f2, assigneeId: agent }).expect(422)).body.code).toBe('ASSIGNEE_NOT_IN_FARM');
      expect((await create({ batchId: randomUUID() }).expect(422)).body.code).toBe('BATCH_NOT_IN_FARM');
    });
    it('valide les données', async () => {
      await create({ title: 'A' }).expect(400);
      await create({ category: 'DANCE' }).expect(400);
      await create({ dueAt: 'demain' }).expect(400);
      await api().post(`${V}/tasks`).send({}).expect(401);
    });
    it('refuse d\u2019écrire quand l\u2019abonnement est verrouillé, mais laisse lire', async () => {
      const t = (await create().expect(201)).body;
      ent.locked.add(owner);
      expect((await create().expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      expect((await api().post(`${V}/tasks/${t.id}/complete`).set(as(owner)).send({}).expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
      await api().get(`${V}/tasks/${t.id}`).set(as(owner)).expect(200);
      await api().get(`${V}/tasks?farmId=${farm}`).set(as(owner)).expect(200);
    });
  });

  describe('visibilité', () => {
    it('montre à un agent seulement ses tâches', async () => {
      const mine = (await create({ title: 'Pour Issa', assigneeId: agent }).expect(201)).body;
      const theirs = (await create({ title: 'Pour Moussa', assigneeId: agent2 }).expect(201)).body;
      await create({ title: 'Sans responsable' }).expect(201);
      const list = await api().get(`${V}/tasks?farmId=${farm}`).set(as(agent)).expect(200);
      expect(list.body.items.map((t: { title: string }) => t.title)).toEqual(['Pour Issa']);
      // le filtre assigneeId d'un agent est ignoré
      expect((await api().get(`${V}/tasks?farmId=${farm}&assigneeId=${agent2}`).set(as(agent)).expect(200)).body.meta.total).toBe(1);
      await api().get(`${V}/tasks/${mine.id}`).set(as(agent)).expect(200);
      expect((await api().get(`${V}/tasks/${theirs.id}`).set(as(agent)).expect(404)).body.code).toBe('TASK_NOT_FOUND');
      expect((await api().get(`${V}/tasks?farmId=${farm}`).set(as(owner)).expect(200)).body.meta.total).toBe(3);
      expect((await api().get(`${V}/tasks?farmId=${farm}`).set(as(sup)).expect(200)).body.meta.total).toBe(3);
      await api().get(`${V}/tasks?farmId=${farm}`).set(as(stranger)).expect(404);
    });
    it('cache la tâche à qui n\u2019a plus accès à la ferme', async () => {
      const t = (await create().expect(201)).body;
      await api().get(`${V}/tasks/${t.id}`).set(as(stranger)).expect(404);
      await api().delete(`${V}/tasks/${t.id}`).set(as(stranger)).expect(404);
    });
    it('liste « mes tâches » toutes fermes confondues, triées par échéance', async () => {
      const farm2 = farms.add(owner, [{ userId: agent, name: 'Issa', role: 'AGENT' }]);
      await create({ title: 'Tard', assigneeId: agent, dueAt: hours(10) }).expect(201);
      await create({ title: 'Tôt', assigneeId: agent, dueAt: hours(1), farmId: farm2 }).expect(201);
      await create({ title: 'Pour un autre', assigneeId: agent2 }).expect(201);
      const mine = await api().get(`${V}/tasks/mine`).set(as(agent)).expect(200);
      expect(mine.body.items.map((t: { title: string }) => t.title)).toEqual(['Tôt', 'Tard']);
    });
  });

  describe('modification, annulation, suppression', () => {
    it('modifie et réassigne ; retire le responsable avec null', async () => {
      const t = (await create({ assigneeId: agent }).expect(201)).body;
      const up = await api().patch(`${V}/tasks/${t.id}`).set(as(sup)).send({ title: 'Nourrir les poussins', priority: 'LOW', assigneeId: agent2 }).expect(200);
      expect(up.body).toMatchObject({ title: 'Nourrir les poussins', priority: 'LOW', assignee: { id: agent2, name: 'Moussa' } });
      expect((await api().patch(`${V}/tasks/${t.id}`).set(as(owner)).send({ assigneeId: null }).expect(200)).body.assignee).toBeNull();
      expect((await api().patch(`${V}/tasks/${t.id}`).set(as(agent2)).send({ title: 'Pirate' }).expect(404)).body.code).toBe('TASK_NOT_FOUND');
    });
    it('interdit à un agent de modifier, annuler ou supprimer même sa tâche', async () => {
      const t = (await create({ assigneeId: agent }).expect(201)).body;
      expect((await api().patch(`${V}/tasks/${t.id}`).set(as(agent)).send({ title: 'Autre titre' }).expect(403)).body.code).toBe('TASK_NOT_ALLOWED');
      await api().post(`${V}/tasks/${t.id}/cancel`).set(as(agent)).expect(403);
      await api().delete(`${V}/tasks/${t.id}`).set(as(agent)).expect(403);
    });
    it('annule puis ne permet plus de modifier ni terminer', async () => {
      const t = (await create().expect(201)).body;
      expect((await api().post(`${V}/tasks/${t.id}/cancel`).set(as(owner)).expect(200)).body.status).toBe('CANCELLED');
      expect((await api().patch(`${V}/tasks/${t.id}`).set(as(owner)).send({ title: 'Encore' }).expect(409)).body.code).toBe('TASK_NOT_OPEN');
      await api().post(`${V}/tasks/${t.id}/complete`).set(as(owner)).send({}).expect(409);
    });
    it('supprime une tâche', async () => {
      const t = (await create().expect(201)).body;
      await api().delete(`${V}/tasks/${t.id}`).set(as(owner)).expect(204);
      await api().get(`${V}/tasks/${t.id}`).set(as(owner)).expect(404);
    });
  });

  describe('réalisation et répétition', () => {
    it('laisse l\u2019agent terminer sa tâche avec une note, pas celle d\u2019un autre', async () => {
      const t = (await create({ assigneeId: agent }).expect(201)).body;
      await api().post(`${V}/tasks/${t.id}/complete`).set(as(agent2)).send({}).expect(404);
      const done = await api().post(`${V}/tasks/${t.id}/complete`).set(as(agent)).send({ note: '2 sacs utilisés' }).expect(200);
      expect(done.body.task).toMatchObject({ status: 'DONE', completedBy: agent, completionNote: '2 sacs utilisés' });
      expect(done.body.next).toBeNull();
      expect((await api().post(`${V}/tasks/${t.id}/complete`).set(as(agent)).send({}).expect(409)).body.code).toBe('TASK_NOT_OPEN');
    });
    it('crée la prochaine occurrence d\u2019une tâche quotidienne, avec le même responsable', async () => {
      const due = hours(2);
      const t = (await create({ assigneeId: agent, recurrence: 'DAILY', dueAt: due }).expect(201)).body;
      expect(t.seriesId).toBe(t.id);
      const done = await api().post(`${V}/tasks/${t.id}/complete`).set(as(agent)).send({}).expect(200);
      expect(done.body.next).toMatchObject({ status: 'TODO', recurrence: 'DAILY', assignee: { id: agent }, seriesId: t.id });
      expect(new Date(done.body.next.dueAt).getTime() - new Date(due).getTime()).toBe(86_400_000);
    });
    it('saute les échéances manquées d\u2019une tâche hebdomadaire en retard', async () => {
      const t = (await create({ recurrence: 'WEEKLY', dueAt: hours(-24 * 20) }).expect(201)).body;
      expect(t.overdue).toBe(true);
      const done = await api().post(`${V}/tasks/${t.id}/complete`).set(as(owner)).send({}).expect(200);
      const next = new Date(done.body.next.dueAt).getTime();
      expect(next).toBeGreaterThan(Date.now());
      expect(next - Date.now()).toBeLessThanOrEqual(7 * 86_400_000);
      expect((next - new Date(t.dueAt).getTime()) % (7 * 86_400_000)).toBe(0);
    });
  });

  describe('envoi pour validation, refus et report', () => {
    const send = (id: string, who: string, body: Record<string, unknown> = {}) => api().post(`${V}/tasks/${id}/complete`).set(as(who)).send(body);
    const review = (id: string, who: string, body: Record<string, unknown>) => api().post(`${V}/tasks/${id}/review`).set(as(who)).send(body);

    it('exige une preuve d\u2019un agent, puis attend la validation', async () => {
      const t = (await create({ assigneeId: agent, proofRequired: true }).expect(201)).body;
      expect(t.proofRequired).toBe(true);
      expect((await send(t.id, agent).expect(422)).body.code).toBe('TASK_PROOF_REQUIRED');
      const sent = await send(t.id, agent, { proof: { note: 'Fait', kg: 12.5, temp: 27 } }).expect(200);
      expect(sent.body.task).toMatchObject({ status: 'SUBMITTED', proof: { note: 'Fait', kg: 12.5, temp: 27 }, completedAt: null });
      expect((await send(t.id, agent, { proof: { note: 'bis' } }).expect(409)).body.code).toBe('TASK_NOT_OPEN');
      expect((await review(t.id, agent, { decision: 'approve' }).expect(403)).body.code).toBe('TASK_NOT_ALLOWED');
      const ok = await review(t.id, sup, { decision: 'approve', comment: 'Merci' }).expect(200);
      expect(ok.body.task).toMatchObject({ status: 'DONE', completedBy: agent, reviewComment: 'Merci' });
      expect((await review(t.id, sup, { decision: 'approve' }).expect(409)).body.code).toBe('TASK_NOT_PENDING');
    });
    it('laisse un responsable terminer directement, sans preuve', async () => {
      const t = (await create({ assigneeId: sup, proofRequired: true }).expect(201)).body;
      expect((await send(t.id, sup).expect(200)).body.task.status).toBe('DONE');
    });
    it('refuse avec un motif obligatoire ; l\u2019agent refait et renvoie', async () => {
      const t = (await create({ assigneeId: agent, proofRequired: true }).expect(201)).body;
      await send(t.id, agent, { proof: { note: 'Fait' } }).expect(200);
      await review(t.id, owner, { decision: 'reject' }).expect(400);
      const rej = await review(t.id, owner, { decision: 'reject', comment: 'Photo floue' }).expect(200);
      expect(rej.body.task).toMatchObject({ status: 'REJECTED', reviewComment: 'Photo floue' });
      const list = await api().get(`${V}/tasks?farmId=${farm}&status=TODO`).set(as(agent)).expect(200);
      expect(list.body.items.map((x: { id: string }) => x.id)).toContain(t.id);
      await send(t.id, agent, { proof: { note: 'Refait', photo: 'data:image/jpeg;base64,AAAA' } }).expect(200);
      expect((await review(t.id, owner, { decision: 'approve' }).expect(200)).body.task.status).toBe('DONE');
    });
    it('crée la prochaine occurrence seulement à la validation', async () => {
      const t = (await create({ assigneeId: agent, proofRequired: true, recurrence: 'DAILY', dueAt: hours(2) }).expect(201)).body;
      await send(t.id, agent, { proof: { note: 'ok' } }).expect(200);
      expect(await prisma.task.count()).toBe(1);
      const ok = await review(t.id, owner, { decision: 'approve' }).expect(200);
      expect(ok.body.next).toMatchObject({ status: 'TODO', proofRequired: true, assignee: { id: agent } });
      expect(await prisma.task.count()).toBe(2);
    });
    it('traite une demande de report : acceptée, l\u2019échéance change ; refusée, elle reste', async () => {
      const due = hours(3); const later = hours(6);
      const a = (await create({ assigneeId: agent, dueAt: due }).expect(201)).body;
      const b = (await create({ assigneeId: agent, dueAt: due }).expect(201)).body;
      await api().post(`${V}/tasks/${a.id}/postpone`).set(as(agent)).send({ reason: 'x', newDueAt: later }).expect(400);
      const asked = await api().post(`${V}/tasks/${a.id}/postpone`).set(as(agent)).send({ reason: 'Pluie forte', newDueAt: later }).expect(200);
      expect(asked.body).toMatchObject({ status: 'POSTPONE_REQUESTED', postponeReason: 'Pluie forte', requestedDueAt: later });
      expect((await api().patch(`${V}/tasks/${a.id}`).set(as(owner)).send({ title: 'Autre' }).expect(409)).body.code).toBe('TASK_NOT_OPEN');
      expect((await review(a.id, sup, { decision: 'approve' }).expect(200)).body.task).toMatchObject({ status: 'TODO', dueAt: later, requestedDueAt: null });
      await api().post(`${V}/tasks/${b.id}/postpone`).set(as(agent)).send({ reason: 'Fatigué', newDueAt: later }).expect(200);
      expect((await review(b.id, sup, { decision: 'reject', comment: 'Non, c\u2019est urgent' }).expect(200)).body.task).toMatchObject({ status: 'TODO', dueAt: due, reviewComment: 'Non, c\u2019est urgent' });
    });
    it('désigne dans l\u2019événement tous les responsables à prévenir, superviseur compris', async () => {
      const t = (await create({ assigneeId: agent, proofRequired: true }).expect(201)).body;
      await send(t.id, agent, { proof: { note: 'Fait' } }).expect(200);
      const ev = await prisma.outboxEvent.findFirst({ where: { type: 'tasks.task.submitted' } });
      expect((ev!.payload as { payload: { managerIds: string[] } }).payload.managerIds.sort()).toEqual([owner, sup].sort());
    });
    it('écrit les événements du circuit de validation', async () => {
      const t = (await create({ assigneeId: agent, proofRequired: true }).expect(201)).body;
      await send(t.id, agent, { proof: { note: 'Fait' } }).expect(200);
      await review(t.id, owner, { decision: 'reject', comment: 'Refaire' }).expect(200);
      await api().post(`${V}/tasks/${t.id}/postpone`).set(as(agent)).send({ reason: 'Pluie', newDueAt: hours(9) }).expect(200);
      await review(t.id, owner, { decision: 'approve' }).expect(200);
      const types = (await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } })).map((e) => e.type);
      expect(types).toEqual(['tasks.task.created', 'tasks.task.assigned', 'tasks.task.submitted', 'tasks.task.rejected', 'tasks.task.postpone_requested', 'tasks.task.postpone_decided']);
    });
  });

  describe('listes, filtres et compteurs', () => {
    it('filtre par statut, retard, catégorie et lot, et compte', async () => {
      await create({ title: 'En retard', dueAt: hours(-3), category: 'CLEANING' }).expect(201);
      const done = (await create({ title: 'Faite', dueAt: hours(-2) }).expect(201)).body;
      await create({ title: 'Plus tard', dueAt: hours(30), batchId: batch }).expect(201);
      await api().post(`${V}/tasks/${done.id}/complete`).set(as(owner)).send({}).expect(200);
      const titles = async (qs: string) => (await api().get(`${V}/tasks?farmId=${farm}&${qs}`).set(as(owner)).expect(200)).body.items.map((t: { title: string }) => t.title);
      expect(await titles('overdue=true')).toEqual(['En retard']);
      expect(await titles('status=DONE')).toEqual(['Faite']);
      expect(await titles('category=CLEANING')).toEqual(['En retard']);
      expect(await titles(`batchId=${batch}`)).toEqual(['Plus tard']);
      expect(await titles('status=TODO')).toEqual(['En retard', 'Plus tard']);
      const s = await api().get(`${V}/tasks/summary?farmId=${farm}`).set(as(owner)).expect(200);
      expect(s.body).toMatchObject({ todo: 2, overdue: 1, doneLast7Days: 1 });
    });
    it('pagine', async () => {
      for (let i = 0; i < 3; i++) await create({ title: `Tâche ${i}` }).expect(201);
      const p = await api().get(`${V}/tasks?farmId=${farm}&pageSize=2&page=2`).set(as(owner)).expect(200);
      expect(p.body.items).toHaveLength(1);
      expect(p.body.meta).toMatchObject({ total: 3, totalPages: 2 });
    });
  });

  describe('événements', () => {
    it('écrit les événements dans l\u2019outbox', async () => {
      const t = (await create({ assigneeId: agent }).expect(201)).body;
      await api().post(`${V}/tasks/${t.id}/complete`).set(as(agent)).send({}).expect(200);
      const types = (await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } })).map((e) => e.type);
      expect(types).toEqual(['tasks.task.created', 'tasks.task.assigned', 'tasks.task.completed']);
    });
    it('retire le responsable des tâches à faire quand le membre quitte la ferme', async () => {
      const t = (await create({ assigneeId: agent }).expect(201)).body;
      const done = (await create({ assigneeId: agent }).expect(201)).body;
      await api().post(`${V}/tasks/${done.id}/complete`).set(as(agent)).send({}).expect(200);
      await consumer.handle({ id: randomUUID(), type: FarmEvents.MemberRemoved, version: 1, occurredAt: new Date().toISOString(), farmId: farm, actorId: owner, payload: { farmId: farm, userId: agent } });
      expect((await api().get(`${V}/tasks/${t.id}`).set(as(owner)).expect(200)).body.assignee).toBeNull();
      expect((await api().get(`${V}/tasks/${done.id}`).set(as(owner)).expect(200)).body.assignee.id).toBe(agent); // l'historique ne change pas
    });
    it('supprime les tâches d\u2019une ferme supprimée', async () => {
      await create().expect(201);
      await consumer.handle({ id: randomUUID(), type: FarmEvents.FarmDeleted, version: 1, occurredAt: new Date().toISOString(), farmId: farm, actorId: owner, payload: { farmId: farm } });
      expect(await prisma.task.count()).toBe(0);
    });
  });
});
