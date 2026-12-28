import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FarmEvents } from '@elevage/contracts';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { FakeEntitlements, FakeFarms, MP4, PDF, PNG, createMediaApp } from './helpers';

const V = '/api/v1';

describe('Service media (bout en bout, vraie base PostgreSQL, stockage disque)', () => {
  let app: INestApplication; let prisma: PrismaService; let ent: FakeEntitlements; let farms: FakeFarms; let tokenFor: (id: string, plat?: string) => string; let consumer: Awaited<ReturnType<typeof createMediaApp>>['consumer'];
  const owner = randomUUID(); const sup = randomUUID(); const agent = randomUUID(); const agent2 = randomUUID(); const stranger = randomUUID(); const editor = randomUUID();
  let farm: string;
  const api = () => request(app.getHttpServer());
  const as = (id: string, plat = 'NONE') => ({ Authorization: `Bearer ${tokenFor(id, plat)}` });
  const send = (who: string, file: Buffer, name: string, fields: Record<string, string> = {}, plat = 'NONE') => {
    let r = api().post(`${V}/media`).set(as(who, plat)).attach('file', file, name);
    for (const [k, v] of Object.entries({ farmId: farm, purpose: 'TASK_PROOF', ...fields })) if (v !== undefined) r = r.field(k, v);
    return r;
  };

  beforeAll(async () => { ({ app, prisma, entitlements: ent, farms, tokenFor, consumer } = await createMediaApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "media"."media_files", "media"."outbox_events"');
    ent.locked.clear(); farms.farms.clear();
    farm = farms.add(owner, [{ userId: sup, role: 'SUPERVISOR' }, { userId: agent, role: 'AGENT' }, { userId: agent2, role: 'AGENT' }]);
  });

  describe('envoi', () => {
    it('range une photo, reconnaît son vrai type et renvoie ses informations', async () => {
      const res = await send(agent, PNG, 'poulailler.png', { refType: 'task', refId: 'abc' }).expect(201);
      expect(res.body).toMatchObject({ farmId: farm, kind: 'IMAGE', contentType: 'image/png', size: PNG.length, name: 'poulailler.png', refType: 'TASK', refId: 'abc', uploadedBy: agent });
      expect(res.body.contentUrl).toBe(`/api/v1/media/${res.body.id}/content`);
      expect(await prisma.mediaFile.count()).toBe(1);
    });
    it('reconnaît PDF et vidéo', async () => {
      expect((await send(owner, PDF, 'ordonnance.pdf', { purpose: 'DOCUMENT' }).expect(201)).body).toMatchObject({ kind: 'DOCUMENT', contentType: 'application/pdf' });
      expect((await send(agent, MP4, 'video.mp4').expect(201)).body).toMatchObject({ kind: 'VIDEO', contentType: 'video/mp4' });
    });
    it('ignore le type annoncé : un HTML ou un script renommé en .png est refusé', async () => {
      await send(agent, Buffer.from('<html><script>alert(1)</script></html>'), 'photo.png').expect(415);
      await send(agent, Buffer.from('#!/bin/sh\nrm -rf /\n'), 'photo.jpg').expect(415);
      await send(agent, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'), 'logo.svg').expect(415);
      expect(await prisma.mediaFile.count()).toBe(0);
    });
    it('refuse un fichier trop lourd pour son type', async () => {
      const big = Buffer.concat([PNG, Buffer.alloc(1.2 * 1024 * 1024, 3)]);
      expect((await send(agent, big, 'grosse.png').expect(413)).body.code).toBe('MEDIA_TOO_LARGE');
    });
    it('exige un fichier et une ferme, et nettoie le nom', async () => {
      await api().post(`${V}/media`).set(as(agent)).field('farmId', farm).expect(400);
      await send(agent, PNG, 'x.png', { farmId: undefined as unknown as string }).expect(400);
      const r = await send(agent, PNG, '../../etc/pa"ss.png').expect(201);
      expect(r.body.name).not.toMatch(/[\\/"]/);
    });
    it('refuse à qui ne fait pas partie de la ferme, et les documents à un agent', async () => {
      await send(stranger, PNG, 'a.png').expect(404);
      expect((await send(agent, PDF, 'facture.pdf', { purpose: 'DOCUMENT' }).expect(403)).body.code).toBe('MEDIA_NOT_ALLOWED');
    });
    it('refuse d\u2019écrire quand l\u2019abonnement est verrouillé', async () => {
      ent.locked.add(owner);
      expect((await send(agent, PNG, 'a.png').expect(403)).body.code).toBe('SUBSCRIPTION_LOCKED');
    });
  });

  describe('lecture', () => {
    it('sert le contenu exact avec des en-têtes sûrs', async () => {
      const id = (await send(agent, PNG, 'a.png').expect(201)).body.id;
      const r = await api().get(`${V}/media/${id}/content`).set(as(owner)).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d: Buffer) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); }).expect(200);
      expect(Buffer.compare(r.body as Buffer, PNG)).toBe(0);
      expect(r.headers['content-type']).toBe('image/png');
      expect(r.headers['x-content-type-options']).toBe('nosniff');
      expect(r.headers['content-security-policy']).toContain("default-src 'none'");
      expect(r.headers['content-disposition']).toContain('inline');
    });
    it('télécharge un document en pièce jointe', async () => {
      const id = (await send(owner, PDF, 'ordonnance.pdf', { purpose: 'DOCUMENT' }).expect(201)).body.id;
      const r = await api().get(`${V}/media/${id}/content`).set(as(sup)).expect(200);
      expect(r.headers['content-disposition']).toContain('inline'); // le PDF s'affiche dans le navigateur
    });
    it('exige un jeton', async () => {
      const id = (await send(agent, PNG, 'a.png').expect(201)).body.id;
      await api().get(`${V}/media/${id}/content`).expect(401);
      await api().get(`${V}/media/${id}`).set(as(stranger)).expect(404);
    });
    it('cloisonne : un agent ne voit pas les fichiers d\u2019un collègue, sauf les pièces jointes d\u2019une tâche ou d\u2019un incident', async () => {
      const own = (await send(agent, PNG, 'a.png').expect(201)).body.id;
      const proof = (await send(agent, PNG, 'b.png', { refType: 'TASK', refId: 't1' }).expect(201)).body.id;
      const other = (await send(agent2, PNG, 'c.png', { purpose: 'OTHER' }).expect(201)).body.id;
      await api().get(`${V}/media/${other}`).set(as(agent)).expect(404);
      await api().get(`${V}/media/${other}`).set(as(owner)).expect(200);
      await api().get(`${V}/media/${other}`).set(as(sup)).expect(200);
      await api().get(`${V}/media/${proof}`).set(as(agent2)).expect(200);
      await api().get(`${V}/media/${own}`).set(as(agent2)).expect(404);
    });
    it('liste les fichiers d\u2019une pièce jointe, et limite l\u2019agent à ses fichiers', async () => {
      await send(agent, PNG, 'a.png', { refType: 'INCIDENT', refId: 'i1' }).expect(201);
      await send(agent2, PNG, 'b.png', { refType: 'INCIDENT', refId: 'i1' }).expect(201);
      await send(agent2, PNG, 'c.png', { purpose: 'OTHER' }).expect(201);
      const att = await api().get(`${V}/media?farmId=${farm}&refType=incident&refId=i1`).set(as(agent)).expect(200);
      expect(att.body.items).toHaveLength(2);
      expect((await api().get(`${V}/media?farmId=${farm}`).set(as(agent)).expect(200)).body.items).toHaveLength(1);
      expect((await api().get(`${V}/media?farmId=${farm}`).set(as(owner)).expect(200)).body.items).toHaveLength(3);
      await api().get(`${V}/media?farmId=${farm}`).set(as(stranger)).expect(404);
      await api().get(`${V}/media`).set(as(owner)).expect(400);
    });
  });

  describe('suppression', () => {
    it('laisse l\u2019auteur ou un responsable supprimer, pas un autre agent', async () => {
      const id = (await send(agent, PNG, 'a.png', { refType: 'TASK', refId: 't' }).expect(201)).body.id;
      expect((await api().delete(`${V}/media/${id}`).set(as(agent2)).expect(403)).body.code).toBe('MEDIA_NOT_ALLOWED');
      await api().delete(`${V}/media/${id}`).set(as(sup)).expect(204);
      await api().get(`${V}/media/${id}/content`).set(as(owner)).expect(404);
      const mine = (await send(agent, PNG, 'b.png').expect(201)).body.id;
      await api().delete(`${V}/media/${mine}`).set(as(agent)).expect(204);
      expect(await prisma.mediaFile.count()).toBe(0);
    });
    it('retire les fichiers d\u2019une ferme supprimée', async () => {
      await send(agent, PNG, 'a.png').expect(201); await send(owner, PDF, 'b.pdf', { purpose: 'DOCUMENT' }).expect(201);
      await consumer.handle({ id: randomUUID(), type: FarmEvents.FarmDeleted, version: 1, occurredAt: new Date().toISOString(), farmId: farm, actorId: owner, payload: { farmId: farm } });
      expect(await prisma.mediaFile.count()).toBe(0);
    });
  });

  describe('fichiers de la plateforme', () => {
    const platform = (who: string, plat: string, purpose = 'GUIDE') => api().post(`${V}/media`).set(as(who, plat)).field('purpose', purpose).attach('file', PNG, 'couverture.png');
    it('sont publiés par le contenu, visibles de tous les comptes connectés', async () => {
      await platform(agent, 'NONE').expect(403);
      const id = (await platform(editor, 'CONTENT').expect(201)).body.id;
      expect((await platform(editor, 'CONTENT').field('farmId', farm).expect(400)).body.code).toBeDefined();
      await api().get(`${V}/media/${id}/content`).set(as(stranger)).expect(200);
      expect((await api().get(`${V}/media?purpose=GUIDE`).set(as(stranger)).expect(200)).body.items).toHaveLength(1);
      await api().delete(`${V}/media/${id}`).set(as(stranger)).expect(403);
      await api().delete(`${V}/media/${id}`).set(as(editor, 'CONTENT')).expect(204);
    });
  });

  describe('événements', () => {
    it('écrit l\u2019envoi et la suppression dans l\u2019outbox', async () => {
      const id = (await send(agent, PNG, 'a.png').expect(201)).body.id;
      await api().delete(`${V}/media/${id}`).set(as(owner)).expect(204);
      expect((await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } })).map((e) => e.type)).toEqual(['media.file.uploaded', 'media.file.deleted']);
    });
  });
});
