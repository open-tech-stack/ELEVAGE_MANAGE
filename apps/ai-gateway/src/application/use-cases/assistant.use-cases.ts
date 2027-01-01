import { Inject, Injectable } from '@nestjs/common';
import { Clock, NotFoundError } from '@elevage/common';
import { AI_CONFIG, AiConfig } from '../../config/ai.config';
import { AiFeatureNotIncludedError, AiLockedError, AiQuotaReachedError } from '../../domain/errors';
import { ChatMessage, EntitlementsPort, Exchange, ExchangeRepository, FarmContext, FarmContextPort, LlmProvider, UsageRepository } from '../../domain/ports/ports';
import { SafetyPolicy } from '../../domain/safety-policy';
import { PromptBuilder } from '../services/prompt-builder';

export interface AskResult { id: string; answer: string; filtered: boolean; model: string; usage: UsageView }
export interface UsageView { period: string; used: number; limit: number; remaining: number; resetsOn: string }

const periodOf = (d: Date) => d.toISOString().slice(0, 7);
const resetsOn = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);

/** Vérifie l'abonnement du propriétaire (état, fonction « assistant ») et donne son quota du mois. */
@Injectable()
export class AssistantAccess {
  constructor(private readonly entitlements: EntitlementsPort, private readonly farmsCtx: FarmContextPort, private readonly clock: Clock) {}

  async resolve(userId: string, bearer: string, farmId?: string): Promise<{ ownerId: string; farm: FarmContext | null; limit: number; period: string; now: Date }> {
    const farm = farmId ? await this.farmsCtx.get(farmId, bearer) : null;
    const ownerId = farm?.ownerId ?? userId;
    const ent = await this.entitlements.get(ownerId);
    if (ent.locked || !ent.plan) throw new AiLockedError(ent.state);
    if (!ent.plan.features.includes('assistant')) throw new AiFeatureNotIncludedError();
    const now = this.clock.now();
    return { ownerId, farm, limit: ent.plan.limits.aiQuota, period: periodOf(now), now };
  }
}

export const KEEP_MAX = 200; export const KEEP_DAYS = 90;
const KEEP = (now: Date) => ({ max: KEEP_MAX, since: new Date(now.getTime() - KEEP_DAYS * 86_400_000) });

/**
 * Pose une question à l'assistant : le quota est réservé avant l'appel (atomique, donc pas de dépassement en parallèle)
 * et rendu si le modèle échoue. La réponse passe par le garde-fou médicaments/doses.
 */
@Injectable()
export class AskAssistantUseCase {
  private readonly safety = new SafetyPolicy();
  constructor(
    private readonly access: AssistantAccess, private readonly usage: UsageRepository, private readonly llm: LlmProvider, private readonly prompts: PromptBuilder, private readonly exchanges: ExchangeRepository, private readonly clock: Clock,
    @Inject(AI_CONFIG) private readonly config: AiConfig,
  ) {}

  async execute(i: { userId: string; bearer: string; message: string; history?: ChatMessage[]; farmId?: string }): Promise<AskResult> {
    const ctx = await this.access.resolve(i.userId, i.bearer, i.farmId);
    const reservation = await this.usage.reserve(ctx.ownerId, ctx.period, ctx.limit);
    if (!reservation.ok) throw new AiQuotaReachedError(ctx.limit, reservation.used, resetsOn(ctx.now));
    const history = (i.history ?? []).filter((m) => m.role !== 'system').slice(-this.config.AI_MAX_HISTORY).map((m) => ({ role: m.role, content: m.content.slice(0, this.config.AI_MAX_MESSAGE_CHARS) }));
    try {
      const completion = await this.llm.complete(this.prompts.build({ message: i.message, history, farm: ctx.farm }));
      const screened = this.safety.screen(completion.text);
      const saved = await this.exchanges.add({ userId: i.userId, farmId: i.farmId ?? null, question: i.message, answer: screened.text, filtered: screened.filtered, model: completion.model }, KEEP(this.clock.now()));
      return { id: saved.id, answer: screened.text, filtered: screened.filtered, model: completion.model, usage: { period: ctx.period, used: reservation.used, limit: ctx.limit, remaining: Math.max(0, ctx.limit - reservation.used), resetsOn: resetsOn(ctx.now) } };
    } catch (e) {
      await this.usage.release(ctx.ownerId, ctx.period);
      throw e;
    }
  }
}

@Injectable()
export class GetUsageUseCase {
  constructor(private readonly access: AssistantAccess, private readonly usage: UsageRepository) {}
  async execute(i: { userId: string; bearer: string; farmId?: string }): Promise<UsageView> {
    const ctx = await this.access.resolve(i.userId, i.bearer, i.farmId);
    const used = await this.usage.used(ctx.ownerId, ctx.period);
    return { period: ctx.period, used, limit: ctx.limit, remaining: Math.max(0, ctx.limit - used), resetsOn: resetsOn(ctx.now) };
  }
}

/** Historique personnel : on ne voit que ses propres échanges, même au sein d'une même ferme. */
@Injectable()
export class ListHistoryUseCase {
  constructor(private readonly exchanges: ExchangeRepository) {}
  execute(i: { userId: string; farmId?: string }): Promise<Exchange[]> { return this.exchanges.list(i.userId, i.farmId ?? null, 50); }
}

@Injectable()
export class RateExchangeUseCase {
  constructor(private readonly exchanges: ExchangeRepository) {}
  async execute(i: { userId: string; id: string; rating: number }): Promise<void> {
    if (!(await this.exchanges.rate(i.userId, i.id, i.rating === 0 ? null : i.rating))) throw new NotFoundError('Échange introuvable');
  }
}

@Injectable()
export class ClearHistoryUseCase {
  constructor(private readonly exchanges: ExchangeRepository) {}
  execute(i: { userId: string; farmId?: string }): Promise<number> { return this.exchanges.clear(i.userId, i.farmId ?? null); }
}

@Injectable()
export class RatingStatsUseCase {
  constructor(private readonly exchanges: ExchangeRepository) {}
  execute(): Promise<{ up: number; down: number; total: number }> { return this.exchanges.ratingCounts(); }
}
