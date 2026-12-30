import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import { Entitlements } from '@elevage/contracts';
import { ProductionAppModule } from '../src/production.module';
import { productionEnvSchema } from '../src/config/production.config';
import { FarmNotFoundError } from '../src/domain/errors';
import { BatchInfo, EntitlementsPort, FarmAccessInfo, FarmPort, FarmRole, FinancePort, HealthPort, NewTaskRequest, TasksPort } from '../src/domain/ports/ports';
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

/** Faux service farms : une ferme, son propriétaire, des membres avec rôle, des lots. */
export class FakeFarms extends FarmPort {
  farms = new Map<string, { ownerId: string; members: Array<{ userId: string; role: FarmRole; active: boolean }>; batches: BatchInfo[] }>();
  add(ownerId: string, members: Array<{ userId: string; role: 'SUPERVISOR' | 'AGENT'; active?: boolean }> = [], batches: BatchInfo[] = []): string {
    const id = randomUUID();
    this.farms.set(id, { ownerId, members: members.map((m) => ({ ...m, active: m.active ?? true })), batches });
    return id;
  }
  async access(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const f = this.farms.get(farmId); const uid = uidOf(bearer);
    if (!f) throw new FarmNotFoundError();
    if (f.ownerId === uid) return { farmId, ownerId: f.ownerId, myRole: 'OWNER' };
    const m = f.members.find((x) => x.userId === uid && x.active);
    if (!m) throw new FarmNotFoundError();
    return { farmId, ownerId: f.ownerId, myRole: m.role };
  }
  async batches(farmId: string, bearer: string): Promise<BatchInfo[]> { await this.access(farmId, bearer); return this.farms.get(farmId)!.batches; }
}

export class FakeTasks extends TasksPort {
  created: Array<NewTaskRequest & { bearer: string }> = [];
  failAfter: number | null = null;
  async create(task: NewTaskRequest, bearer: string): Promise<void> {
    if (this.failAfter !== null && this.created.length >= this.failAfter) throw new Error('service des tâches indisponible');
    this.created.push({ ...task, bearer });
  }
}
export class FakeHealth extends HealthPort {
  losses = new Map<string, number>();
  async lossesByBatch(): Promise<Map<string, number>> { return this.losses; }
}

export class FakeFinance extends FinancePort {
  sold = new Map<string, number>();
  async soldByBatch(): Promise<Map<string, number>> { return this.sold; }
}

export async function createProductionApp() {
  const config = loadConfig(productionEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', PRODUCTION_DATABASE_URL: baseUrl.replace(/schema=\w+/, 'schema=production'),
    JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'), INTERNAL_API_KEY: 'cle-de-test-interne-0123456789', OUTBOX_INTERVAL_MS: '0',
  });
  const entitlements = new FakeEntitlements(); const farms = new FakeFarms(); const tasks = new FakeTasks(); const health = new FakeHealth(); const finance = new FakeFinance();
  const moduleRef = await Test.createTestingModule({ imports: [ProductionAppModule.register(config)] }).overrideProvider(EntitlementsPort).useValue(entitlements).overrideProvider(FarmPort).useValue(farms).overrideProvider(TasksPort).useValue(tasks).overrideProvider(HealthPort).useValue(health).overrideProvider(FinancePort).useValue(finance).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string, plat = 'NONE') => jwt.sign({ sub: userId, sid: randomUUID(), plat }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), entitlements, farms, tasks, health, finance, consumer: app.get(FarmEventsConsumer), tokenFor };
}
