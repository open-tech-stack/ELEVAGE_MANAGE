import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import { PlatformRole } from '@elevage/contracts';
import { BillingModule } from '../src/billing.module';
import { billingEnvSchema } from '../src/config/billing.config';
import { DefaultCatalogSeeder } from '../src/infrastructure/seed/default-catalog.seeder';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const b64 = (s: string) => Buffer.from(s).toString('base64');
export const INTERNAL_KEY = 'cle-de-test-interne-0123456789';

const baseUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth';
const billingUrl = baseUrl.replace(/schema=\w+/, 'schema=billing');

export async function createBillingApp(overrides: NodeJS.ProcessEnv = {}): Promise<{ app: INestApplication; prisma: PrismaService; tokenFor: (userId: string, role?: PlatformRole) => string }> {
  const config = loadConfig(billingEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', BILLING_DATABASE_URL: billingUrl, JWT_PUBLIC_KEY: b64(publicKey),
    INTERNAL_API_KEY: INTERNAL_KEY, OUTBOX_INTERVAL_MS: '0', EXPIRY_SCAN_INTERVAL_MS: '0', ...overrides,
  });
  const moduleRef = await Test.createTestingModule({ imports: [BillingModule.register(config)] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string, role: PlatformRole = PlatformRole.None) => jwt.sign({ sub: userId, sid: randomUUID(), plat: role }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), tokenFor };
}

export async function resetDatabase(prisma: PrismaService, app: INestApplication): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE "billing"."subscription_events", "billing"."subscriptions", "billing"."payments", "billing"."outbox_events", "billing"."plans", "billing"."payment_methods" CASCADE`);
  await app.get(DefaultCatalogSeeder).onApplicationBootstrap();
}
