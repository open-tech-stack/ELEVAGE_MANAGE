import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import { Entitlements, FeatureKey, SalaryPeriod } from '@elevage/contracts';
import { FinanceAppModule } from '../src/finance.module';
import { financeEnvSchema } from '../src/config/finance.config';
import { FarmNotFoundError } from '../src/domain/errors';
import { BatchInfo, EntitlementsPort, FarmAccessInfo, FarmPort, FarmRole, TeamMember, WithdrawalInfo, WithdrawalPort } from '../src/domain/ports/ports';
import { FarmEventsConsumer } from '../src/infrastructure/consumers/farm-events.consumer';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const baseUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth';
export const uidOf = (bearer: string): string => JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()).sub as string;

export class FakeEntitlements extends EntitlementsPort {
  locked = new Set<string>();
  /** Fonctions retirées de la formule d'un propriétaire. */
  missing = new Map<string, FeatureKey[]>();
  async get(ownerId: string): Promise<Entitlements> {
    const locked = this.locked.has(ownerId); const drop = this.missing.get(ownerId) ?? [];
    const features = (Object.values(FeatureKey) as FeatureKey[]).filter((f) => !drop.includes(f));
    return { ownerId, state: locked ? 'EXPIRED' : 'ACTIVE', locked, endsAt: null, plan: { id: 'pro', name: 'Pro', limits: { farms: 2, supervisors: 3, agents: 10, batches: 10, aiQuota: 200 }, features } };
  }
}

/** Faux service farms : une ferme, son propriétaire, des membres avec rôle et rémunération, des lots. */
export class FakeFarms extends FarmPort {
  farms = new Map<string, { ownerId: string; members: Array<TeamMember>; batches: BatchInfo[] }>();
  add(ownerId: string, members: Array<{ userId: string; name: string; role: 'SUPERVISOR' | 'AGENT'; active?: boolean; pay?: { amount: number; period: SalaryPeriod } }> = [], batches: BatchInfo[] = []): string {
    const id = randomUUID();
    this.farms.set(id, { ownerId, members: members.map((m) => ({ userId: m.userId, name: m.name, role: m.role, active: m.active ?? true, remuneration: m.pay ?? null })), batches });
    return id;
  }
  async access(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const f = this.farms.get(farmId); const uid = uidOf(bearer);
    if (!f) throw new FarmNotFoundError();
    if (f.ownerId === uid) return { farmId, ownerId: f.ownerId, myRole: 'OWNER' };
    const m = f.members.find((x) => x.userId === uid && x.active);
    if (!m) throw new FarmNotFoundError();
    return { farmId, ownerId: f.ownerId, myRole: m.role as FarmRole };
  }
  async batches(farmId: string, bearer: string): Promise<BatchInfo[]> { await this.access(farmId, bearer); return this.farms.get(farmId)!.batches; }
  async members(farmId: string, bearer: string): Promise<TeamMember[]> { await this.access(farmId, bearer); return this.farms.get(farmId)!.members; }
}

/** Faux carnet de santé : délais d'attente en cours, ou service indisponible. */
export class FakeWithdrawals extends WithdrawalPort {
  items: WithdrawalInfo[] = []; down = false;
  async active(): Promise<{ available: boolean; items: WithdrawalInfo[] }> { return this.down ? { available: false, items: [] } : { available: true, items: this.items }; }
}

export async function createFinanceApp() {
  const config = loadConfig(financeEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', FINANCE_DATABASE_URL: baseUrl.replace(/schema=\w+/, 'schema=finance'),
    JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'), INTERNAL_API_KEY: 'cle-de-test-interne-0123456789', OUTBOX_INTERVAL_MS: '0',
  });
  const entitlements = new FakeEntitlements(); const farms = new FakeFarms(); const withdrawals = new FakeWithdrawals();
  const moduleRef = await Test.createTestingModule({ imports: [FinanceAppModule.register(config)] }).overrideProvider(EntitlementsPort).useValue(entitlements).overrideProvider(FarmPort).useValue(farms).overrideProvider(WithdrawalPort).useValue(withdrawals).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string) => jwt.sign({ sub: userId, sid: randomUUID(), plat: 'NONE' }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), entitlements, farms, withdrawals, consumer: app.get(FarmEventsConsumer), tokenFor };
}
