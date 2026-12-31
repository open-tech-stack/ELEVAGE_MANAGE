import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig, ValidationError } from '@elevage/common';
import { Entitlements, PlanLimits } from '@elevage/contracts';
import { FarmsModule } from '../src/farms.module';
import { farmsEnvSchema } from '../src/config/farms.config';
import { AccountsPort, EntitlementsPort, ProvisionedAccount } from '../src/domain/ports/peers';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const b64 = (s: string) => Buffer.from(s).toString('base64');
const baseUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth';

export const PRO_LIMITS: PlanLimits = { farms: 2, supervisors: 3, agents: 10, batches: 10, aiQuota: 200 };

/** Faux service billing : l'abonnement de chaque propriétaire se règle depuis le test. */
export class FakeEntitlements extends EntitlementsPort {
  private readonly byOwner = new Map<string, Entitlements>();
  set(ownerId: string, e: Partial<Entitlements> & { limits?: PlanLimits }): void {
    const limits = e.limits ?? PRO_LIMITS;
    this.byOwner.set(ownerId, { ownerId, state: 'ACTIVE', locked: false, endsAt: null, plan: { id: 'pro', name: 'Pro', limits, features: ['assistant', 'payroll'] }, ...e });
  }
  async get(ownerId: string): Promise<Entitlements> { return this.byOwner.get(ownerId) ?? { ownerId, state: 'NONE', locked: true, plan: null, endsAt: null }; }
}

/** Faux service auth : un numéro = un compte ; le code n'est donné qu'à la création. */
export class FakeAccounts extends AccountsPort {
  readonly byPhone = new Map<string, string>();
  resets: Array<{ userId: string; ownerId: string }> = [];
  async resetCode(userId: string, ownerId: string): Promise<string> { this.resets.push({ userId, ownerId }); return '739104'; }
  async provision(i: { name: string; phone: string; createdBy: string }): Promise<ProvisionedAccount> {
    const phone = `+226${i.phone.replace(/\D/g, '').slice(-8)}`;
    if (!/^\+226\d{8}$/.test(phone) || i.phone.replace(/\D/g, '').length < 8) throw new ValidationError('Numéro invalide', 'INVALID_PHONE');
    const known = this.byPhone.get(phone);
    if (known) return { userId: known, name: i.name, phone, created: false, code: null };
    const userId = randomUUID(); this.byPhone.set(phone, userId);
    return { userId, name: i.name, phone, created: true, code: '482913' };
  }
}

export async function createFarmsApp() {
  const config = loadConfig(farmsEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', FARMS_DATABASE_URL: baseUrl.replace(/schema=\w+/, 'schema=farms'),
    JWT_PUBLIC_KEY: b64(publicKey), INTERNAL_API_KEY: 'cle-de-test-interne-0123456789', OUTBOX_INTERVAL_MS: '0',
  });
  const entitlements = new FakeEntitlements(); const accounts = new FakeAccounts();
  const moduleRef = await Test.createTestingModule({ imports: [FarmsModule.register(config)] })
    .overrideProvider(EntitlementsPort).useValue(entitlements).overrideProvider(AccountsPort).useValue(accounts).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string, plat = 'NONE') => jwt.sign({ sub: userId, sid: randomUUID(), plat }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), entitlements, accounts, tokenFor };
}

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE "farms"."batches", "farms"."members", "farms"."farms", "farms"."outbox_events" CASCADE`);
}
