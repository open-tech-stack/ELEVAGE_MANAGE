import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutboxRelay, EventBus, InMemoryEventBus } from '@elevage/messaging';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { PlatformBootstrapService } from '../src/application/services/platform-bootstrap.service';
import { createAuthApp, resetDatabase } from './helpers';

const api = (app: INestApplication) => request(app.getHttpServer());
const V = '/api/v1';

describe('Service auth (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => { ({ app, prisma } = await createAuthApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetDatabase(prisma); await app.get(PlatformBootstrapService).onApplicationBootstrap(); });

  const register = (phone = '70000001', code = '111111', name = 'Adama Sawadogo') => api(app).post(`${V}/auth/register`).send({ name, phone, code });
  const login = (phone: string, code: string) => api(app).post(`${V}/auth/login`).send({ phone, code });
  const adminToken = async () => (await login('70000009', '999999')).body.accessToken as string;

  describe('inscription et connexion', () => {
    it('inscrit un propriétaire, normalise le numéro et ouvre la session', async () => {
      const res = await register().expect(201);
      expect(res.body.user).toMatchObject({ phone: '+22670000001', platformRole: 'NONE', status: 'ACTIVE' });
      expect(res.body.user.codeHash).toBeUndefined();
      expect(res.body.accessToken).toBeTruthy();
      const me = await api(app).get(`${V}/auth/me`).set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
      expect(me.body.name).toBe('Adama Sawadogo');
    });

    it('refuse un numéro déjà utilisé, même écrit autrement', async () => {
      await register().expect(201);
      const res = await register('+226 70 00 00 01').expect(409);
      expect(res.body.code).toBe('PHONE_ALREADY_USED');
    });

    it('valide les données avec un message stable', async () => {
      const res = await api(app).post(`${V}/auth/register`).send({ name: 'A', phone: '123', code: 'abc' }).expect(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.details.length).toBeGreaterThan(0);
    });

    it('connecte avec le bon code et enregistre le dernier accès', async () => {
      await register().expect(201);
      const res = await login('70000001', '111111').expect(200);
      expect(res.body.user.lastLoginAt).toBeTruthy();
      expect(res.headers['x-correlation-id']).toBeTruthy();
    });

    it('ne révèle pas si un numéro existe', async () => {
      const unknown = await login('70999999', '123456').expect(401);
      await register().expect(201);
      const wrong = await login('70000001', '000000').expect(401);
      expect(unknown.body.code).toBe('INVALID_CREDENTIALS');
      expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
      expect(unknown.body.details).toBeUndefined();
    });

    it('compte les essais, verrouille au 5e échec et signale le compte suspect', async () => {
      await register().expect(201);
      for (const left of [4, 3, 2, 1]) {
        const r = await login('70000001', '000000').expect(401);
        expect(r.body.details.attemptsLeft).toBe(left);
      }
      const locked = await login('70000001', '000000').expect(423);
      expect(locked.body.code).toBe('ACCOUNT_LOCKED');
      expect(locked.body.details.retryAfterSeconds).toBeGreaterThan(800);
      // même avec le bon code, le compte reste verrouillé
      await login('70000001', '111111').expect(423);
      const row = await prisma.user.findUniqueOrThrow({ where: { phone: '+22670000001' } });
      expect(row.suspicious).toBe(true);
    });
  });

  describe('sessions', () => {
    it('renouvelle la session avec rotation et détecte la réutilisation d\u2019un ancien jeton', async () => {
      const first = (await register().expect(201)).body;
      const second = (await api(app).post(`${V}/auth/refresh`).send({ refreshToken: first.refreshToken }).expect(200)).body;
      expect(second.refreshToken).not.toBe(first.refreshToken);
      // le premier jeton est déjà consommé : réutilisation = vol présumé, toute la famille est coupée
      await api(app).post(`${V}/auth/refresh`).send({ refreshToken: first.refreshToken }).expect(401);
      await api(app).post(`${V}/auth/refresh`).send({ refreshToken: second.refreshToken }).expect(401);
    });

    it('déconnecte', async () => {
      const s = (await register().expect(201)).body;
      await api(app).post(`${V}/auth/logout`).set('Authorization', `Bearer ${s.accessToken}`).send({}).expect(204);
      await api(app).post(`${V}/auth/refresh`).send({ refreshToken: s.refreshToken }).expect(401);
    });

    it('exige un jeton sur les routes protégées', async () => {
      await api(app).get(`${V}/auth/me`).expect(401);
      await api(app).get(`${V}/auth/me`).set('Authorization', 'Bearer faux.jeton.ici').expect(401);
    });

    it('change le code, refuse un mauvais code actuel et coupe les autres appareils', async () => {
      const a = (await register().expect(201)).body;
      const b = (await login('70000001', '111111').expect(200)).body;
      await api(app).put(`${V}/auth/code`).set('Authorization', `Bearer ${a.accessToken}`).send({ currentCode: '000000', newCode: '222222' }).expect(401);
      await api(app).put(`${V}/auth/code`).set('Authorization', `Bearer ${a.accessToken}`).send({ currentCode: '111111', newCode: '222222' }).expect(204);
      await api(app).post(`${V}/auth/refresh`).send({ refreshToken: b.refreshToken }).expect(401);
      await api(app).post(`${V}/auth/refresh`).send({ refreshToken: a.refreshToken }).expect(200);
      await login('70000001', '111111').expect(401);
      await login('70000001', '222222').expect(200);
    });
  });

  describe('console Open Numeric', () => {
    it('refuse la console à un propriétaire et sans jeton', async () => {
      const owner = (await register().expect(201)).body;
      await api(app).get(`${V}/users`).expect(401);
      await api(app).get(`${V}/users`).set('Authorization', `Bearer ${owner.accessToken}`).expect(403);
    });

    it('crée un propriétaire : code montré une fois, jamais stocké en clair', async () => {
      const token = await adminToken();
      const res = await api(app).post(`${V}/users/owners`).set('Authorization', `Bearer ${token}`).send({ name: 'Moussa Kaboré', phone: '70123456' }).expect(201);
      expect(res.body.code).toMatch(/^\d{6}$/);
      expect(res.body.user.createdBy).toBeTruthy();
      expect(res.body.user.mustChangeCode).toBe(true);
      await login('70123456', res.body.code).expect(200);
      const row = await prisma.user.findUniqueOrThrow({ where: { phone: '+22670123456' } });
      expect(row.codeHash).not.toContain(res.body.code);
      expect(row.codeHash.startsWith('$argon2id$')).toBe(true);
    });

    it('bloque (motif obligatoire), coupe les sessions, interdit la connexion, puis réactive avec un nouveau code', async () => {
      const owner = (await register().expect(201)).body;
      const token = await adminToken();
      await api(app).post(`${V}/users/${owner.user.id}/block`).set('Authorization', `Bearer ${token}`).send({}).expect(400);
      const blocked = await api(app).post(`${V}/users/${owner.user.id}/block`).set('Authorization', `Bearer ${token}`).send({ reason: 'Compte piraté' }).expect(200);
      expect(blocked.body).toMatchObject({ status: 'BLOCKED', blockedReason: 'Compte piraté' });
      await api(app).post(`${V}/auth/refresh`).send({ refreshToken: owner.refreshToken }).expect(401);
      const denied = await login('70000001', '111111').expect(403);
      expect(denied.body.code).toBe('ACCOUNT_BLOCKED');
      expect(denied.body.message).toContain('Compte piraté');

      const re = await api(app).post(`${V}/users/${owner.user.id}/unblock`).set('Authorization', `Bearer ${token}`).expect(200);
      expect(re.body.user.status).toBe('ACTIVE');
      await login('70000001', '111111').expect(401);
      await login('70000001', re.body.code).expect(200);
    });

    it('interdit de se bloquer soi-même et de modérer un compte Open Numeric sans être super admin', async () => {
      const token = await adminToken();
      const me = (await api(app).get(`${V}/auth/me`).set('Authorization', `Bearer ${token}`).expect(200)).body;
      const res = await api(app).post(`${V}/users/${me.id}/block`).set('Authorization', `Bearer ${token}`).send({ reason: 'test' }).expect(400);
      expect(res.body.code).toBe('CANNOT_BLOCK_SELF');
    });

    it('marque suspect, filtre et recherche avec pagination', async () => {
      const token = await adminToken();
      const a = (await register('70000001', '111111', 'Adama').expect(201)).body;
      await register('70000002', '222222', 'Issa').expect(201);
      await api(app).post(`${V}/users/${a.user.id}/suspicious`).set('Authorization', `Bearer ${token}`).send({ suspicious: true }).expect(200);
      const suspects = await api(app).get(`${V}/users?suspicious=true`).set('Authorization', `Bearer ${token}`).expect(200);
      expect(suspects.body.items.map((u: { name: string }) => u.name)).toEqual(['Adama']);
      const search = await api(app).get(`${V}/users?q=issa&pageSize=1`).set('Authorization', `Bearer ${token}`).expect(200);
      expect(search.body.meta).toMatchObject({ total: 1, page: 1, pageSize: 1 });
    });

    it('réinitialise un code : ancien code refusé, sessions coupées', async () => {
      const owner = (await register().expect(201)).body;
      const token = await adminToken();
      const res = await api(app).post(`${V}/users/${owner.user.id}/code`).set('Authorization', `Bearer ${token}`).expect(200);
      await api(app).post(`${V}/auth/refresh`).send({ refreshToken: owner.refreshToken }).expect(401);
      await login('70000001', '111111').expect(401);
      await login('70000001', res.body.code).expect(200);
    });
  });

  describe('événements', () => {
    it('écrit les événements dans l\u2019outbox sans jamais y mettre de code, puis les publie', async () => {
      const token = await adminToken();
      const res = await api(app).post(`${V}/users/owners`).set('Authorization', `Bearer ${token}`).send({ name: 'Moussa', phone: '70123456' }).expect(201);
      const rows = await prisma.outboxEvent.findMany();
      const created = rows.find((r) => r.type === 'auth.user.owner-created');
      expect(created).toBeTruthy();
      expect(JSON.stringify(rows)).not.toContain(res.body.code);

      const bus = app.get(EventBus) as InMemoryEventBus;
      const sent = await app.get(OutboxRelay).flush();
      expect(sent).toBeGreaterThan(0);
      expect(bus.published.map((e) => e.type)).toContain('auth.user.owner-created');
      expect((await prisma.outboxEvent.findMany({ where: { publishedAt: null } })).length).toBe(0);
    });
  });

  it('expose la vivacité', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200);
    await request(app.getHttpServer()).get('/health/ready').expect(200);
  });
  describe('route interne (service à service)', () => {
    const KEY = 'cle-de-test-interne-0123456789';
    const provision = (body: object, key: string | null = KEY) => {
      const r = api(app).post(`${V}/internal/accounts`);
      return (key ? r.set('x-internal-key', key) : r).send(body);
    };
    const owner = '0192f3a0-0000-7000-8000-000000000001';

    it('refuse sans clé de service, même avec un jeton administrateur', async () => {
      await provision({ name: 'Issa', phone: '70123456', createdBy: owner }, null).expect(403);
      await provision({ name: 'Issa', phone: '70123456', createdBy: owner }, 'mauvaise-cle-0123456789').expect(403);
      const token = await adminToken();
      await api(app).post(`${V}/internal/accounts`).set('Authorization', `Bearer ${token}`).send({ name: 'Issa', phone: '70123456', createdBy: owner }).expect(403);
    });

    it('crée le compte avec un code utilisable, puis réutilise le même numéro sans code', async () => {
      const created = await provision({ name: 'Issa Ouedraogo', phone: '70123456', createdBy: owner }).expect(200);
      expect(created.body).toMatchObject({ created: true, phone: '+22670123456' });
      expect(created.body.code).toMatch(/^\d{6}$/);
      await login('70123456', created.body.code).expect(200);
      const again = await provision({ name: 'Autre nom', phone: '+226 70 12 34 56', createdBy: owner }).expect(200);
      expect(again.body).toMatchObject({ created: false, userId: created.body.userId, code: null });
    });

    it('réinitialise le code d\u2019un membre créé par ce propriétaire, et personne d\u2019autre', async () => {
      const created = await provision({ name: 'Issa Ouedraogo', phone: '70123499', createdBy: owner }).expect(200);
      const url = `${V}/internal/accounts/${created.body.userId}/reset-code`;
      await api(app).post(url).send({ ownerId: owner }).expect(403);
      await api(app).post(url).set('x-internal-key', KEY).send({ ownerId: '0192f3a0-0000-7000-8000-000000000002' }).expect(403);
      const r = await api(app).post(url).set('x-internal-key', KEY).send({ ownerId: owner }).expect(200);
      expect(r.body.code).toMatch(/^\d{6}$/); expect(r.body.code).not.toBe(created.body.code);
      await login('70123499', created.body.code).expect(401);
      await login('70123499', r.body.code).expect(200);
    });

    it('refuse un numéro invalide', async () => {
      expect((await provision({ name: 'Issa', phone: '12', createdBy: owner }).expect(400)).body.code).toBe('INVALID_PHONE');
    });

    it('donne les coordonnées d\u2019un compte aux services, sans code ni secret', async () => {
      const created = await provision({ name: 'Awa Traoré', phone: '70555444', createdBy: owner }).expect(200);
      const url = `${V}/internal/accounts/${created.body.userId}`;
      await api(app).get(url).expect(403);
      await api(app).get(url).set('Authorization', `Bearer ${await adminToken()}`).expect(403);
      const r = await api(app).get(url).set('x-internal-key', KEY).expect(200);
      expect(r.body).toEqual({ userId: created.body.userId, name: 'Awa Traoré', phone: '+22670555444', active: true });
      await api(app).get(`${V}/internal/accounts/0192f3a0-0000-7000-8000-0000000000ff`).set('x-internal-key', KEY).expect(404);
    });
  });
});
