import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import type { DomainEvent, PlatformRole } from '@elevage/contracts';
import { NotificationsAppModule } from '../src/notifications.module';
import { notificationsEnvSchema } from '../src/config/notifications.config';
import { AccountContact, AccountPort, SmsProvider, SmsResult } from '../src/domain/ports/ports';
import { EventsConsumer } from '../src/infrastructure/consumers/events.consumer';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const baseUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth';

/** Faux service auth : coordonnées des comptes. */
export class FakeAccounts extends AccountPort {
  accounts = new Map<string, AccountContact>();
  add(userId: string, over: Partial<AccountContact> = {}): void { this.accounts.set(userId, { userId, name: 'Utilisateur', phone: '70123456', active: true, ...over }); }
  async contact(userId: string): Promise<AccountContact | null> { return this.accounts.get(userId) ?? null; }
}
/** Faux fournisseur SMS : garde ce qui serait parti, peut échouer à la demande. */
export class FakeSms extends SmsProvider {
  readonly name = 'fake';
  sent: Array<{ phone: string; text: string }> = [];
  fail = false;
  async send(phone: string, text: string): Promise<SmsResult> {
    if (this.fail) return { ok: false, error: 'Fournisseur indisponible' };
    this.sent.push({ phone, text });
    return { ok: true };
  }
}

export const event = (type: string, payload: Record<string, unknown>, actorId: string | null = null): DomainEvent => ({ id: randomUUID(), type, version: 1, occurredAt: new Date().toISOString(), farmId: (payload.farmId as string) ?? null, actorId, payload });

export async function createNotificationsApp() {
  const config = loadConfig(notificationsEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', NOTIFICATIONS_DATABASE_URL: baseUrl.replace(/schema=\w+/, 'schema=notifications'),
    JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'), INTERNAL_API_KEY: 'cle-de-test-interne-0123456789',
  });
  const accounts = new FakeAccounts(); const sms = new FakeSms();
  const moduleRef = await Test.createTestingModule({ imports: [NotificationsAppModule.register(config)] }).overrideProvider(AccountPort).useValue(accounts).overrideProvider(SmsProvider).useValue(sms).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string, role: PlatformRole = 'NONE') => jwt.sign({ sub: userId, sid: randomUUID(), plat: role }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), consumer: app.get(EventsConsumer), accounts, sms, tokenFor };
}
