import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeFarmProfiles, createContentApp } from './helpers';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const V = '/api/v1';
const BODY = 'Texte du guide : étapes pratiques, vérifications à faire chaque jour.';

describe('Service content (bout en bout, vraie base PostgreSQL)', () => {
  let app: INestApplication; let prisma: PrismaService; let farms: FakeFarmProfiles; let tokenFor: (id: string, role?: 'NONE' | 'CONTENT' | 'SUPER_ADMIN' | 'SUPPORT') => string;
  const editor = randomUUID(); const admin = randomUUID(); const support = randomUUID(); const owner = randomUUID(); const agent = randomUUID(); const stranger = randomUUID();
  const api = () => request(app.getHttpServer());
  const as = (id: string, role: 'NONE' | 'CONTENT' | 'SUPER_ADMIN' | 'SUPPORT' = 'NONE') => ({ Authorization: `Bearer ${tokenFor(id, role)}` });
  const guide = (over: Record<string, unknown> = {}, who = as(editor, 'CONTENT')) =>
    api().post(`${V}/content/guides`).set(who).send({ title: 'Démarrage des poussins', summary: 'Préparer le poulailler avant l\u2019arrivée des poussins', body: BODY, topic: 'HOUSING', species: 'BROILER', ageFromDays: 0, ageToDays: 14, ...over });
  const publish = (id: string) => api().post(`${V}/content/guides/${id}/publish`).set(as(editor, 'CONTENT')).expect(200);
  const verify = (id: string, body: Record<string, unknown>) => api().put(`${V}/content/guides/${id}/verification`).set(as(editor, 'CONTENT')).send(body);

  beforeAll(async () => { ({ app, prisma, farms, tokenFor } = await createContentApp()); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await prisma.$executeRawUnsafe('TRUNCATE "content"."guides", "content"."partners", "content"."guide_progress", "content"."outbox_events"'); farms.farms.clear(); });

  describe('rédaction', () => {
    it('crée un brouillon non vérifié, réservé au rôle Contenu', async () => {
      const g = (await guide().expect(201)).body;
      expect(g).toMatchObject({ title: 'Démarrage des poussins', published: false, version: 1, species: 'BROILER', ageFromDays: 0, ageToDays: 14, verification: { status: 'UNVERIFIED', method: null } });
      await guide({}, as(admin, 'SUPER_ADMIN')).expect(201);
      expect((await guide({}, as(support, 'SUPPORT')).expect(403)).body.code).toBe('FORBIDDEN');
      await guide({}, as(owner)).expect(403);
      await api().post(`${V}/content/guides`).send({}).expect(401);
    });
    it('valide le contenu', async () => {
      await guide({ title: 'AB' }).expect(400);
      await guide({ summary: 'court' }).expect(400);
      await guide({ body: 'trop court' }).expect(400);
      await guide({ topic: 'MAGIE' }).expect(400);
      await guide({ species: 'DRAGON' }).expect(400);
      await guide({ ageFromDays: -1 }).expect(400);
      await guide({ ageFromDays: 30, ageToDays: 10 }).expect(400);
      await guide({ attachments: [{ name: 'Fiche', url: 'ftp://exemple.org/x' }] }).expect(400);
      await guide({ attachments: Array.from({ length: 11 }, (_, i) => ({ name: `f${i}`, url: 'https://exemple.org/x.pdf' })) }).expect(400);
      expect((await guide({ attachments: [{ name: 'Fiche', url: 'https://exemple.org/fiche.pdf' }] }).expect(201)).body.attachments).toEqual([{ name: 'Fiche', url: 'https://exemple.org/fiche.pdf' }]);
    });
    it('modifie, publie, retire et supprime', async () => {
      const g = (await guide().expect(201)).body;
      const up = (await api().patch(`${V}/content/guides/${g.id}`).set(as(editor, 'CONTENT')).send({ title: 'Démarrage amélioré', species: null, ageToDays: null }).expect(200)).body;
      expect(up).toMatchObject({ title: 'Démarrage amélioré', species: null, ageToDays: null, version: 2 });
      expect((await publish(g.id)).body).toMatchObject({ published: true }); expect((await publish(g.id)).body.publishedAt).toBeTruthy();
      await api().post(`${V}/content/guides/${g.id}/unpublish`).set(as(editor, 'CONTENT')).expect(200);
      await api().patch(`${V}/content/guides/${g.id}`).set(as(owner)).send({ title: 'Piraté' }).expect(403);
      await api().delete(`${V}/content/guides/${g.id}`).set(as(owner)).expect(403);
      await api().delete(`${V}/content/guides/${g.id}`).set(as(editor, 'CONTENT')).expect(204);
      await api().get(`${V}/content/guides/${g.id}`).set(as(editor, 'CONTENT')).expect(404);
    });
  });

  describe('vérification', () => {
    it('exige une preuve pour « vérifié »', async () => {
      const g = (await guide().expect(201)).body;
      expect((await verify(g.id, { status: 'VERIFIED' }).expect(422)).body.code).toBe('VERIFICATION_EVIDENCE_REQUIRED');
      expect((await verify(g.id, { status: 'VERIFIED', method: 'VETERINARIAN', name: 'Dr Ouédraogo' }).expect(422)).body.code).toBe('VERIFICATION_EVIDENCE_REQUIRED');
      expect((await verify(g.id, { status: 'VERIFIED', method: 'STANDARD' }).expect(422)).body.code).toBe('VERIFICATION_EVIDENCE_REQUIRED');
      const vet = (await verify(g.id, { status: 'VERIFIED', method: 'VETERINARIAN', name: 'Dr Ouédraogo', contact: '+22670000000', note: 'Relu le 26/12' }).expect(200)).body;
      expect(vet.verification).toMatchObject({ status: 'VERIFIED', method: 'VETERINARIAN', verifierName: 'Dr Ouédraogo', verifierContact: '+22670000000', standardReference: null, note: 'Relu le 26/12' });
      expect(vet.verification.verifiedAt).toBeTruthy();
      const std = (await verify(g.id, { status: 'VERIFIED', method: 'STANDARD', reference: 'Norme NF V18-xxx, justificatif n°12' }).expect(200)).body;
      expect(std.verification).toMatchObject({ method: 'STANDARD', standardReference: 'Norme NF V18-xxx, justificatif n°12', verifierName: null, verifierContact: null });
    });
    it('efface la preuve pour les autres statuts', async () => {
      const g = (await guide().expect(201)).body;
      await verify(g.id, { status: 'VERIFIED', method: 'STANDARD', reference: 'Référence 1' }).expect(200);
      for (const status of ['PENDING', 'TO_REVIEW', 'UNVERIFIED']) {
        const r = (await verify(g.id, { status }).expect(200)).body;
        expect(r.verification).toMatchObject({ status, method: null, standardReference: null, verifiedAt: null });
      }
      await verify(g.id, { status: 'AUTRE' }).expect(400);
      await api().put(`${V}/content/guides/${g.id}/verification`).set(as(owner)).send({ status: 'VERIFIED', method: 'STANDARD', reference: 'x1' }).expect(403);
    });
    it('remet un guide vérifié « à vérifier » quand son texte change', async () => {
      const g = (await guide().expect(201)).body;
      await verify(g.id, { status: 'VERIFIED', method: 'VETERINARIAN', name: 'Dr Sawadogo', contact: 'dr@exemple.org' }).expect(200);
      const same = (await api().patch(`${V}/content/guides/${g.id}`).set(as(editor, 'CONTENT')).send({ title: g.title, attachments: [{ name: 'Lien', url: 'https://exemple.org/a' }] }).expect(200)).body;
      expect(same).toMatchObject({ version: 1, verification: { status: 'VERIFIED' } });
      const changed = (await api().patch(`${V}/content/guides/${g.id}`).set(as(editor, 'CONTENT')).send({ body: `${BODY} Ajout important.` }).expect(200)).body;
      expect(changed).toMatchObject({ version: 2, verification: { status: 'TO_REVIEW', verifiedAt: null } });
    });
  });

  describe('lecture', () => {
    it('ne montre que les guides publiés aux utilisateurs, tout à Open Numeric', async () => {
      const a = (await guide({ title: 'Guide publié' }).expect(201)).body; await publish(a.id);
      const b = (await guide({ title: 'Brouillon caché' }).expect(201)).body;
      const list = (await api().get(`${V}/content/guides`).set(as(owner)).expect(200)).body;
      expect(list.items.map((x: { id: string }) => x.id)).toEqual([a.id]);
      expect(list.items[0]).not.toHaveProperty('body');
      expect((await api().get(`${V}/content/guides?published=false`).set(as(owner)).expect(200)).body.meta.total).toBe(1);
      expect((await api().get(`${V}/content/guides?published=false`).set(as(editor, 'CONTENT')).expect(200)).body.items.map((x: { id: string }) => x.id)).toEqual([b.id]);
      expect((await api().get(`${V}/content/guides`).set(as(editor, 'CONTENT')).expect(200)).body.meta.total).toBe(2);
      expect((await api().get(`${V}/content/guides/${a.id}`).set(as(owner)).expect(200)).body.body).toBe(BODY);
      expect((await api().get(`${V}/content/guides/${b.id}`).set(as(owner)).expect(404)).body.code).toBe('GUIDE_NOT_FOUND');
      await api().get(`${V}/content/guides/${b.id}`).set(as(editor, 'CONTENT')).expect(200);
      await api().get(`${V}/content/guides`).expect(401);
    });
    it('filtre par espèce, thème, statut et recherche', async () => {
      const mk = async (over: Record<string, unknown>) => { const g = (await guide(over).expect(201)).body; await publish(g.id); return g; };
      const poulet = await mk({ title: 'Aliment du poulet', topic: 'FEEDING', species: 'BROILER' });
      const poisson = await mk({ title: 'Qualité de l\u2019eau du bassin', topic: 'WATER', species: 'CATFISH' });
      const general = await mk({ title: 'Registre de la ferme', topic: 'MANAGEMENT', species: null, ageFromDays: null, ageToDays: null });
      await verify(poisson.id, { status: 'VERIFIED', method: 'STANDARD', reference: 'Réf norme 9' }).expect(200);
      const ids = async (qs: string) => (await api().get(`${V}/content/guides?${qs}`).set(as(owner)).expect(200)).body.items.map((x: { id: string }) => x.id).sort();
      expect(await ids('species=BROILER')).toEqual([poulet.id, general.id].sort());
      expect(await ids('topic=WATER')).toEqual([poisson.id]);
      expect(await ids('verification=VERIFIED')).toEqual([poisson.id]);
      expect(await ids('q=REGISTRE')).toEqual([general.id]);
    });
  });

  describe('recommandation selon la ferme', () => {
    it('propose les guides de l\u2019espèce et de l\u2019âge des lots actifs, vérifiés d\u2019abord', async () => {
      const mk = async (over: Record<string, unknown>) => { const g = (await guide(over).expect(201)).body; await publish(g.id); return g; };
      const demarrage = await mk({ title: 'Démarrage poussins', species: 'BROILER', ageFromDays: 0, ageToDays: 14 });
      const finition = await mk({ title: 'Finition poulets', species: 'BROILER', ageFromDays: 35, ageToDays: 60 });
      const croissance = await mk({ title: 'Croissance poulets', species: 'BROILER', ageFromDays: null, ageToDays: null });
      const eau = await mk({ title: 'Eau du bassin', topic: 'WATER', species: 'CATFISH', ageFromDays: null, ageToDays: null });
      const general = await mk({ title: 'Registre de la ferme', topic: 'MANAGEMENT', species: null, ageFromDays: null, ageToDays: null });
      const brouillon = (await guide({ title: 'Brouillon poulet', species: 'BROILER', ageFromDays: null, ageToDays: null }).expect(201)).body;
      await verify(croissance.id, { status: 'VERIFIED', method: 'VETERINARIAN', name: 'Dr Kaboré', contact: '70112233' }).expect(200);
      await verify(general.id, { status: 'PENDING' }).expect(200);

      const { farmId, batchIds } = farms.add([owner, agent], [{ species: 'BROILER', ageDays: 10 }, { species: 'BROILER', ageDays: 70, status: 'CLOSED' }]);
      const r = (await api().get(`${V}/content/recommended?farmId=${farmId}`).set(as(owner)).expect(200)).body;
      expect(r.species).toEqual(['BROILER']);
      expect(r.items.map((x: { title: string }) => x.title)).toEqual(['Croissance poulets', 'Registre de la ferme', 'Démarrage poussins']);
      const by = Object.fromEntries(r.items.map((x: { id: string; matchedBatchIds: string[] }) => [x.id, x.matchedBatchIds]));
      expect(by[demarrage.id]).toEqual([batchIds[0]]); expect(by[croissance.id]).toEqual([batchIds[0]]); expect(by[general.id]).toEqual([]);
      const seen = r.items.map((x: { id: string }) => x.id);
      for (const hidden of [finition.id, eau.id, brouillon.id]) expect(seen).not.toContain(hidden);
      expect((await api().get(`${V}/content/recommended?farmId=${farmId}`).set(as(agent)).expect(200)).body.items).toHaveLength(3);
      expect((await api().get(`${V}/content/recommended?farmId=${farmId}&topic=MANAGEMENT`).set(as(owner)).expect(200)).body.items.map((x: { id: string }) => x.id)).toEqual([general.id]);
    });
    it('suit l\u2019âge qui avance et les espèces ajoutées', async () => {
      const mk = async (over: Record<string, unknown>) => { const g = (await guide(over).expect(201)).body; await publish(g.id); return g; };
      const finition = await mk({ title: 'Finition poulets', species: 'BROILER', ageFromDays: 35, ageToDays: 60 });
      const eau = await mk({ title: 'Eau du bassin', topic: 'WATER', species: 'CATFISH', ageFromDays: null, ageToDays: null });
      const { farmId } = farms.add([owner], [{ species: 'BROILER', ageDays: 40 }, { species: 'CATFISH', ageDays: 20 }]);
      const ids = (await api().get(`${V}/content/recommended?farmId=${farmId}`).set(as(owner)).expect(200)).body.items.map((x: { id: string }) => x.id).sort();
      expect(ids).toEqual([finition.id, eau.id].sort());
    });
    it('ne propose que les guides généraux à une ferme sans lot, et protège la ferme', async () => {
      const g = (await guide({ title: 'Registre', species: null, ageFromDays: null, ageToDays: null, topic: 'MANAGEMENT' }).expect(201)).body; await publish(g.id);
      const s = (await guide({ title: 'Poulets', species: 'BROILER', ageFromDays: null, ageToDays: null }).expect(201)).body; await publish(s.id);
      const { farmId } = farms.add([owner], []);
      expect((await api().get(`${V}/content/recommended?farmId=${farmId}`).set(as(owner)).expect(200)).body.items.map((x: { id: string }) => x.id)).toEqual([g.id]);
      expect((await api().get(`${V}/content/recommended?farmId=${farmId}`).set(as(stranger)).expect(404)).body.code).toBe('FARM_NOT_FOUND');
      await api().get(`${V}/content/recommended`).set(as(owner)).expect(400);
    });
  });

  it('écrit les changements de publication et de vérification dans l\u2019outbox', async () => {
    const g = (await guide().expect(201)).body; await publish(g.id);
    await verify(g.id, { status: 'VERIFIED', method: 'STANDARD', reference: 'Réf 42' }).expect(200);
    await api().delete(`${V}/content/guides/${g.id}`).set(as(editor, 'CONTENT')).expect(204);
    expect((await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } })).map((e) => e.type)).toEqual(['content.guide.published', 'content.guide.verification-changed', 'content.guide.deleted']);
  });

  describe('partenaires', () => {
    const partner = (over: Record<string, unknown> = {}, who = as(editor, 'CONTENT')) =>
      api().post(`${V}/content/partners`).set(who).send({ kind: 'VENDOR', name: 'Aliments du Sahel', phone: '70112233', region: 'Ouagadougou', species: ['BROILER'], description: 'Aliment démarrage et croissance', model: 'COMMISSION', fee: 5000, ...over });

    it('est tenu par le rôle Contenu et masque le téléphone aux éleveurs', async () => {
      await partner({}, as(support, 'SUPPORT')).expect(403);
      await partner({}, as(owner)).expect(403);
      const p = (await partner().expect(201)).body;
      expect(p).toMatchObject({ name: 'Aliments du Sahel', phone: '70112233', model: 'COMMISSION', fee: 5000, contacts: 0, visible: true });
      const seen = (await api().get(`${V}/content/partners`).set(as(owner)).expect(200)).body;
      expect(seen).toHaveLength(1); expect(seen[0].phone).toBeUndefined(); expect(seen[0].fee).toBeUndefined();
    });
    it('compte les mises en relation et révèle le numéro', async () => {
      const p = (await partner().expect(201)).body;
      const c = (await api().post(`${V}/content/partners/${p.id}/contact`).set(as(owner)).expect(200)).body;
      expect(c).toEqual({ id: p.id, name: 'Aliments du Sahel', phone: '70112233' });
      await api().post(`${V}/content/partners/${p.id}/contact`).set(as(agent)).expect(200);
      expect((await api().get(`${V}/content/partners`).set(as(editor, 'CONTENT')).expect(200)).body[0].contacts).toBe(2);
    });
    it('cache un partenaire masqué, filtre par espèce et supprime', async () => {
      const a = (await partner().expect(201)).body;
      const b = (await partner({ name: 'Alevins du Houet', kind: 'VENDOR', species: ['CATFISH'], visible: false }).expect(201)).body;
      expect((await api().get(`${V}/content/partners`).set(as(owner)).expect(200)).body.map((x: { name: string }) => x.name)).toEqual(['Aliments du Sahel']);
      expect((await api().get(`${V}/content/partners`).set(as(editor, 'CONTENT')).expect(200)).body).toHaveLength(2);
      await api().post(`${V}/content/partners/${b.id}/contact`).set(as(owner)).expect(404);
      await api().patch(`${V}/content/partners/${b.id}`).set(as(editor, 'CONTENT')).send({ visible: true, paid: true }).expect(200);
      expect((await api().get(`${V}/content/partners`).query({ species: 'CATFISH' }).set(as(owner)).expect(200)).body.map((x: { name: string }) => x.name)).toEqual(['Alevins du Houet']);
      await api().delete(`${V}/content/partners/${a.id}`).set(as(editor, 'CONTENT')).expect(204);
      await api().delete(`${V}/content/partners/${a.id}`).set(as(editor, 'CONTENT')).expect(404);
    });
  });

  describe('progression', () => {
    it('garde les guides lus et le meilleur score, pour chaque utilisateur', async () => {
      const g = (await guide().expect(201)).body; await publish(g.id);
      await api().post(`${V}/content/progress`).set(as(owner)).send({ guideId: g.id }).expect(200);
      await api().post(`${V}/content/progress`).set(as(owner)).send({ guideId: g.id, score: 60 }).expect(200);
      const r = (await api().post(`${V}/content/progress`).set(as(owner)).send({ guideId: g.id, score: 40 }).expect(200)).body;
      expect(r).toMatchObject({ guideId: g.id, read: true, score: 60 });
      expect((await api().get(`${V}/content/progress`).set(as(owner)).expect(200)).body).toHaveLength(1);
      expect((await api().get(`${V}/content/progress`).set(as(agent)).expect(200)).body).toEqual([]);
    });
    it('refuse un score invalide et un guide non publié', async () => {
      const g = (await guide().expect(201)).body;
      await api().post(`${V}/content/progress`).set(as(owner)).send({ guideId: g.id }).expect(404);
      await publish(g.id);
      await api().post(`${V}/content/progress`).set(as(owner)).send({ guideId: g.id, score: 150 }).expect(400);
    });
  });
});
