import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import { Entitlements } from '@elevage/contracts';
import { TasksModule } from '../src/tasks.module';
import { tasksEnvSchema } from '../src/config/tasks.config';
import { FarmNotFoundError, TaskNotAllowedError } from '../src/domain/errors';
import { EntitlementsPort, FarmAccessInfo, FarmPort, FarmRole, TeamMember } from '../src/domain/ports/ports';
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
  farms = new Map<string, { ownerId: string; members: Array<TeamMember & { role: FarmRole }>; batches: string[] }>();
  add(ownerId: string, members: Array<{ userId: string; name: string; role: 'SUPERVISOR' | 'AGENT'; active?: boolean }> = [], batches: string[] = []): string {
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
  async members(farmId: string, bearer: string): Promise<TeamMember[]> {
    const info = await this.access(farmId, bearer);
    if (info.myRole === 'AGENT') throw new TaskNotAllowedError();
    return this.farms.get(farmId)!.members;
  }
  async managerIds(farmId: string): Promise<string[]> { const f = this.farms.get(farmId); return f ? [f.ownerId, ...f.members.filter((m) => m.role === 'SUPERVISOR' && m.active).map((m) => m.userId)] : []; }
  async batchIds(farmId: string): Promise<string[]> { return this.farms.get(farmId)?.batches ?? []; }
}

export async function createTasksApp() {
  const config = loadConfig(tasksEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', TASKS_DATABASE_URL: baseUrl.replace(/schema=\w+/, 'schema=tasks'),
    JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'), INTERNAL_API_KEY: 'cle-de-test-interne-0123456789', OUTBOX_INTERVAL_MS: '0',
  });
  const entitlements = new FakeEntitlements(); const farms = new FakeFarms();
  const moduleRef = await Test.createTestingModule({ imports: [TasksModule.register(config)] }).overrideProvider(EntitlementsPort).useValue(entitlements).overrideProvider(FarmPort).useValue(farms).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string, plat = 'NONE') => jwt.sign({ sub: userId, sid: randomUUID(), plat }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), entitlements, farms, consumer: app.get(FarmEventsConsumer), tokenFor };
}
