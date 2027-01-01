import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { configureApp, loadConfig } from '@elevage/common';
import { Entitlements, FeatureKey, Species } from '@elevage/contracts';
import { AiGatewayModule } from '../src/ai-gateway.module';
import { aiEnvSchema } from '../src/config/ai.config';
import { FarmUnreachableError } from '../src/domain/errors';
import { ChatMessage, Completion, EntitlementsPort, FarmContext, FarmContextPort, LlmProvider } from '../src/domain/ports/ports';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const baseUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/elevage?schema=auth';

export class FakeEntitlements extends EntitlementsPort {
  private readonly byOwner = new Map<string, Entitlements>();
  set(ownerId: string, o: { aiQuota?: number; features?: FeatureKey[]; locked?: boolean } = {}): void {
    this.byOwner.set(ownerId, { ownerId, state: o.locked ? 'EXPIRED' : 'ACTIVE', locked: o.locked ?? false, endsAt: null,
      plan: { id: 'standard', name: 'Standard', limits: { farms: 1, supervisors: 1, agents: 3, batches: 3, aiQuota: o.aiQuota ?? 5 }, features: o.features ?? ['assistant'] } });
  }
  async get(ownerId: string): Promise<Entitlements> { return this.byOwner.get(ownerId) ?? { ownerId, state: 'NONE', locked: true, plan: null, endsAt: null }; }
}

export class FakeFarms extends FarmContextPort {
  readonly farms = new Map<string, FarmContext & { members: string[] }>();
  add(ownerId: string, species: Species[], members: string[] = []): FarmContext {
    const f = { farmId: randomUUID(), ownerId, name: 'Ferme Sawadogo', species, batches: species.map((s) => ({ species: s, ageDays: 12, status: 'ACTIVE' })), members };
    this.farms.set(f.farmId, f); return f;
  }
  async get(farmId: string, bearer: string): Promise<FarmContext> {
    const f = this.farms.get(farmId);
    const uid = JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()).sub as string;
    if (!f || (f.ownerId !== uid && !f.members.includes(uid))) throw new FarmUnreachableError();
    return f;
  }
}

export class FakeLlm extends LlmProvider {
  readonly calls: ChatMessage[][] = [];
  reply: string | Error = 'Surveillez la température et la ventilation.';
  delayMs = 0;
  async complete(messages: ChatMessage[]): Promise<Completion> {
    this.calls.push(messages);
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    if (this.reply instanceof Error) throw this.reply;
    return { text: this.reply, model: 'fake/free-model:free' };
  }
}

export async function createAiApp() {
  const config = loadConfig(aiEnvSchema, {
    NODE_ENV: 'test', LOG_LEVEL: 'silent', SWAGGER_ENABLED: 'false', AI_DATABASE_URL: baseUrl.replace(/schema=\w+/, 'schema=ai'),
    JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'), INTERNAL_API_KEY: 'cle-de-test-interne-0123456789',
  });
  const entitlements = new FakeEntitlements(); const farms = new FakeFarms(); const llm = new FakeLlm();
  const moduleRef = await Test.createTestingModule({ imports: [AiGatewayModule.register(config)] })
    .overrideProvider(EntitlementsPort).useValue(entitlements).overrideProvider(FarmContextPort).useValue(farms).overrideProvider(LlmProvider).useValue(llm).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const jwt = new JwtService({});
  const tokenFor = (userId: string, plat = 'NONE') => jwt.sign({ sub: userId, sid: randomUUID(), plat }, { privateKey, algorithm: 'RS256', expiresIn: 600 });
  return { app, prisma: app.get(PrismaService), entitlements, farms, llm, tokenFor };
}
