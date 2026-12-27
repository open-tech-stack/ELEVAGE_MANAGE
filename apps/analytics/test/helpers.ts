import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import type { DomainEvent, PlatformRole } from '@elevage/contracts';
import { AnalyticsAppModule } from '../src/analytics.module';
import { analyticsEnvSchema } from '../src/config/analytics.config';
import { FarmNotFoundError } from '../src/domain/errors';
import { FarmAccessInfo, FarmPort, FarmRole } from '../src/domain/ports/ports';
import { EventsConsumer } from '../src/infrastructure/consumers/events.consumer';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const baseUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth';
export const uidOf = (bearer: string): string => JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()).sub as string;

/** Faux service farms : qui est quoi dans quelle ferme. */
export class FakeFarms extends FarmPort {
  farms = new Map<string, { ownerId: string; roles: Map<string, FarmRole> }>();
  add(ownerId: string, others: Record<string, FarmRole> = {}): string {
    const id = randomUUID();
    this.farms.set(id, { ownerId, roles: new Map([[ownerId, 'OWNER'], ...Object.entries(others)] as Array<[string, FarmRole]>) });
    return id;
  }
  async access(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const f = this.farms.get(farmId); const role = f?.roles.get(uidOf(bearer));
    if (!f || !role) throw new FarmNotFoundError();
    return { farmId, ownerId: f.ownerId, myRole: role };
  }
}

export const event = (type: string, farmId: string | null, actorId: string | null, payload: Record<string, unknown> = {}, occurredAt = new Date()): DomainEvent =>
  ({ id: randomUUID(), type, version: 1, occurredAt: occurredAt.toISOString(), farmId, actorId, payload });

export async function createAnalyticsApp() {
  const config = loadConfig(analyticsEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', ANALYTICS_DATABASE_URL: baseUrl.replace(/schema=\w+/, 'schema=analytics'),
    JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'), INTERNAL_API_KEY: 'cle-de-test-interne-0123456789',
  });
  const farms = new FakeFarms();
  const moduleRef = await Test.createTestingModule({ imports: [AnalyticsAppModule.register(config)] }).overrideProvider(FarmPort).useValue(farms).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string, role: PlatformRole = 'NONE') => jwt.sign({ sub: userId, sid: randomUUID(), plat: role }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), consumer: app.get(EventsConsumer), farms, tokenFor };
}
