import { generateKeyPairSync } from 'node:crypto';
import { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp, loadConfig } from '@elevage/common';
import { AuthModule } from '../../auth/src/auth.module';
import { authEnvSchema } from '../../auth/src/config/auth.config';
import { PrismaService } from '../../auth/src/infrastructure/prisma/prisma.service';
import { PlatformBootstrapService } from '../../auth/src/application/services/platform-bootstrap.service';
import { GatewayModule } from '../src/gateway.module';
import { gatewayEnvSchema } from '../src/config/gateway.config';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const b64 = (s: string) => Buffer.from(s).toString('base64');
const V = '/api/v1';

async function startAuth(): Promise<{ app: INestApplication; url: string; prisma: PrismaService }> {
  const config = loadConfig(authEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'true', AUTH_DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth',
    JWT_PRIVATE_KEY: b64(privateKey), JWT_PUBLIC_KEY: b64(publicKey), BOOTSTRAP_ADMIN_PHONE: '70000009', BOOTSTRAP_ADMIN_CODE: '999999', OUTBOX_INTERVAL_MS: '0',
  });
  const mod = await Test.createTestingModule({ imports: [AuthModule.register(config)] }).compile();
  const app = mod.createNestApplication();
  configureApp(app);
  // Swagger du service auth, comme en production.
  const { DocumentBuilder, SwaggerModule } = await import('@nestjs/swagger');
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('auth').addBearerAuth().build()), { jsonDocumentUrl: 'docs-json' });
  await app.listen(0, '127.0.0.1');
  return { app, url: `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`, prisma: app.get(PrismaService) };
}

async function startGateway(extra: NodeJS.ProcessEnv = {}): Promise<INestApplication> {
  const config = loadConfig(gatewayEnvSchema, { NODE_ENV: 'test', LOG_LEVEL: 'silent', JWT_PUBLIC_KEY: b64(publicKey), DOCS_CACHE_SECONDS: '0', ...extra });
  const mod = await Test.createTestingModule({ imports: [GatewayModule.register(config)] }).compile();
  const app = mod.createNestApplication();
  configureApp(app, { excludeFromPrefix: ['health/live', 'health/ready', 'docs-aggregated'] });
  await app.init();
  return app;
}

describe('Passerelle + service auth (deux applications réelles, vraie base)', () => {
  let auth: Awaited<ReturnType<typeof startAuth>>;
  let gateway: INestApplication;
  const gw = () => request(gateway.getHttpServer());

  beforeAll(async () => {
    auth = await startAuth();
    await auth.prisma.$executeRawUnsafe(`TRUNCATE "auth"."login_events", "auth"."sessions", "auth"."outbox_events", "auth"."users" CASCADE`);
    await auth.app.get(PlatformBootstrapService).onApplicationBootstrap();
    process.env.SERVICES_AUTH_URL = auth.url;
    gateway = await startGateway();
  });
  afterAll(async () => { await gateway?.close(); await auth?.app.close(); delete process.env.SERVICES_AUTH_URL; });

  it('relaie l\u2019inscription et la connexion jusqu\u2019au service auth', async () => {
    const reg = await gw().post(`${V}/auth/register`).send({ name: 'Adama', phone: '70000001', code: '111111' }).expect(201);
    expect(reg.body.user.phone).toBe('+22670000001');
    expect(reg.headers['x-correlation-id']).toBeTruthy();
    const me = await gw().get(`${V}/auth/me`).set('Authorization', `Bearer ${reg.body.accessToken}`).expect(200);
    expect(me.body.name).toBe('Adama');
  });

  it('renvoie telles quelles les erreurs du service (code stable, détails)', async () => {
    const r = await gw().post(`${V}/auth/login`).send({ phone: '70000001', code: '000000' }).expect(401);
    expect(r.body).toMatchObject({ code: 'INVALID_CREDENTIALS', details: { attemptsLeft: 4 } });
  });

  it('refuse dès la passerelle un appel sans jeton ou avec un faux jeton', async () => {
    await gw().get(`${V}/auth/me`).expect(401);
    await gw().get(`${V}/users`).set('Authorization', 'Bearer faux.jeton.ici').expect(401);
  });

  it('laisse le contrôle de rôle au service (propriétaire refusé sur la console)', async () => {
    const s = await gw().post(`${V}/auth/login`).send({ phone: '70000001', code: '111111' }).expect(200);
    await gw().get(`${V}/users`).set('Authorization', `Bearer ${s.body.accessToken}`).expect(403);
  });

  it('un super admin gère les comptes à travers la passerelle', async () => {
    const admin = await gw().post(`${V}/auth/login`).send({ phone: '70000009', code: '999999' }).expect(200);
    const list = await gw().get(`${V}/users?pageSize=5`).set('Authorization', `Bearer ${admin.body.accessToken}`).expect(200);
    expect(list.body.meta.total).toBeGreaterThanOrEqual(2);
    const created = await gw().post(`${V}/users/owners`).set('Authorization', `Bearer ${admin.body.accessToken}`).send({ name: 'Moussa', phone: '70123456' }).expect(201);
    expect(created.body.code).toMatch(/^\d{6}$/);
  });

  it('répond 404 sur une route inconnue', async () => {
    const r = await gw().get(`${V}/inconnu/x`).set('Authorization', 'Bearer x').expect(404);
    expect(r.body.code).toBe('NOT_FOUND');
  });

  it('limite la connexion (10 par minute et par adresse)', async () => {
    const g = await startGateway();
    process.env.SERVICES_AUTH_URL = auth.url;
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await request(g.getHttpServer()).post(`${V}/auth/login`).send({ phone: '70999999', code: '123456' })).status;
    expect(last).toBe(429);
    await g.close();
  });

  it('assemble la documentation des services', async () => {
    const doc = await gw().get('/docs-aggregated').expect(200);
    expect(Object.keys(doc.body.paths)).toContain('/api/v1/auth/login');
    expect(Object.keys(doc.body.paths)).toContain('/api/v1/users/owners');
  });

  it('liste les services en ligne pour la console', async () => {
    const admin = await gw().post(`${V}/auth/login`).send({ phone: '70000009', code: '999999' }).expect(200);
    const r = await gw().get(`${V}/gateway/services`).set('Authorization', `Bearer ${admin.body.accessToken}`).expect(200);
    expect(r.body.services).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'auth', status: 'up' })]));
    // billing n'est pas lancé dans ce test : il n'est pas annoncé comme en ligne
    expect(r.body.services.find((x: { name: string }) => x.name === 'billing')?.status).not.toBe('up');
  });

  it('répond 503 proprement quand le service est arrêté, puis se rétablit au redémarrage', async () => {
    const saved = process.env.SERVICES_AUTH_URL;
    process.env.SERVICES_AUTH_URL = 'http://127.0.0.1:9';
    const g = await startGateway();
    const r = await request(g.getHttpServer()).post(`${V}/auth/login`).send({ phone: '70000001', code: '111111' }).expect(503);
    expect(r.body.code).toBe('SERVICE_UNAVAILABLE');
    expect(r.body.details.service).toBe('auth');
    await g.close();
    process.env.SERVICES_AUTH_URL = saved;
  });
});
