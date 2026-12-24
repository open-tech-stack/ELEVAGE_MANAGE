import { generateKeyPairSync } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import { AuthModule } from '../src/auth.module';
import { authEnvSchema } from '../src/config/auth.config';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const b64 = (s: string) => Buffer.from(s).toString('base64');

export async function createAuthApp(overrides: NodeJS.ProcessEnv = {}): Promise<{ app: INestApplication; prisma: PrismaService }> {
  const config = loadConfig(authEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false',
    AUTH_DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth',
    JWT_PRIVATE_KEY: b64(privateKey), JWT_PUBLIC_KEY: b64(publicKey),
    BOOTSTRAP_ADMIN_PHONE: '70000009', BOOTSTRAP_ADMIN_CODE: '999999', OUTBOX_INTERVAL_MS: '0', INTERNAL_API_KEY: 'cle-de-test-interne-0123456789', ...overrides,
  });
  const moduleRef = await Test.createTestingModule({ imports: [AuthModule.register(config)] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE "auth"."login_events", "auth"."sessions", "auth"."outbox_events", "auth"."users" CASCADE`);
}
