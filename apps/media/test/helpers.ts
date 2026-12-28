import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import { Entitlements } from '@elevage/contracts';
import { MediaModule } from '../src/media.module';
import { mediaEnvSchema } from '../src/config/media.config';
import { FarmNotFoundError } from '../src/domain/errors';
import { EntitlementsPort, FarmAccessInfo, FarmPort, FarmRole } from '../src/domain/ports/ports';
import { FarmEventsConsumer } from '../src/infrastructure/consumers/farm-events.consumer';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const baseUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth';
export const uidOf = (bearer: string): string => JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()).sub as string;

export class FakeEntitlements extends EntitlementsPort {
  locked = new Set<string>();
  async get(ownerId: string): Promise<Entitlements> {
    const locked = this.locked.has(ownerId);
    return { ownerId, state: locked ? 'EXPIRED' : 'ACTIVE', locked, endsAt: null, plan: null };
  }
}
export class FakeFarms extends FarmPort {
  farms = new Map<string, { ownerId: string; members: Array<{ userId: string; role: FarmRole }> }>();
  add(ownerId: string, members: Array<{ userId: string; role: 'SUPERVISOR' | 'AGENT' }> = []): string { const id = randomUUID(); this.farms.set(id, { ownerId, members }); return id; }
  async access(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const f = this.farms.get(farmId); const uid = uidOf(bearer);
    if (!f) throw new FarmNotFoundError();
    if (f.ownerId === uid) return { farmId, ownerId: f.ownerId, myRole: 'OWNER' };
    const m = f.members.find((x) => x.userId === uid);
    if (!m) throw new FarmNotFoundError();
    return { farmId, ownerId: f.ownerId, myRole: m.role };
  }
}

/** Petits fichiers réels (les premiers octets suffisent pour être reconnus). */
export const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
export const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
export const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(40, 2)]);

export async function createMediaApp(over: Record<string, string> = {}) {
  const config = loadConfig(mediaEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', MEDIA_DATABASE_URL: baseUrl.replace(/schema=\w+/, 'schema=media'),
    JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'), INTERNAL_API_KEY: 'cle-de-test-interne-0123456789', OUTBOX_INTERVAL_MS: '0',
    STORAGE_DRIVER: 'local', STORAGE_LOCAL_DIR: mkdtempSync(join(tmpdir(), 'media-test-')), MAX_IMAGE_MB: '1', MAX_DOCUMENT_MB: '1', MAX_VIDEO_MB: '2', ...over,
  });
  const entitlements = new FakeEntitlements(); const farms = new FakeFarms();
  const moduleRef = await Test.createTestingModule({ imports: [MediaModule.register(config)] }).overrideProvider(EntitlementsPort).useValue(entitlements).overrideProvider(FarmPort).useValue(farms).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string, plat = 'NONE') => jwt.sign({ sub: userId, sid: randomUUID(), plat }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), entitlements, farms, consumer: app.get(FarmEventsConsumer), tokenFor };
}
