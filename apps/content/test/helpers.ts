import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import { PlatformRole, Species } from '@elevage/contracts';
import { ContentAppModule } from '../src/content.module';
import { contentEnvSchema } from '../src/config/content.config';
import { FarmNotFoundError } from '../src/domain/errors';
import { FarmContentProfile, FarmProfilePort } from '../src/domain/ports/ports';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const baseUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth';
export const uidOf = (bearer: string): string => JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()).sub as string;

/** Faux service farms : ce que contient chaque ferme, visible de ses membres seulement. */
export class FakeFarmProfiles extends FarmProfilePort {
  farms = new Map<string, { members: string[]; species: Species[]; batches: FarmContentProfile['batches'] }>();
  add(members: string[], batches: Array<{ species: Species; ageDays: number; status?: string }>): { farmId: string; batchIds: string[] } {
    const farmId = randomUUID();
    const rows = batches.map((b) => ({ id: randomUUID(), species: b.species, status: b.status ?? 'ACTIVE', ageDays: b.ageDays }));
    this.farms.set(farmId, { members, species: [...new Set(rows.map((r) => r.species))], batches: rows });
    return { farmId, batchIds: rows.map((r) => r.id) };
  }
  async profile(farmId: string, bearer: string): Promise<FarmContentProfile> {
    const f = this.farms.get(farmId);
    if (!f || !f.members.includes(uidOf(bearer))) throw new FarmNotFoundError();
    return { farmId, species: f.species, hasActiveBatches: f.batches.some((b) => b.status === 'ACTIVE'), batches: f.batches };
  }
}

export async function createContentApp() {
  const config = loadConfig(contentEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', CONTENT_DATABASE_URL: baseUrl.replace(/schema=\w+/, 'schema=content'),
    JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'), INTERNAL_API_KEY: 'cle-de-test-interne-0123456789', OUTBOX_INTERVAL_MS: '0',
  });
  const farms = new FakeFarmProfiles();
  const moduleRef = await Test.createTestingModule({ imports: [ContentAppModule.register(config)] }).overrideProvider(FarmProfilePort).useValue(farms).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string, role: PlatformRole = 'NONE') => jwt.sign({ sub: userId, sid: randomUUID(), plat: role }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), farms, tokenFor };
}
