import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import type { GuideTopic, Page, Species, VerificationMethod, VerificationStatus } from '@elevage/contracts';
import { Attachment, Guide, Verification } from '../../domain/guide.entity';
import { GuideNotFoundError } from '../../domain/errors';
import { FarmProfilePort, GuideRepository, PageRequest } from '../../domain/ports/ports';
import { GuideMapper } from '../mappers';
import { GuideSummaryView, GuideView, RecommendationsView } from '../views';

/** Rédacteurs Open Numeric (contenu ou super admin) : voient aussi les brouillons. */
export interface Actor { userId: string; staff: boolean }

const rank: Record<VerificationStatus, number> = { VERIFIED: 0, PENDING: 1, TO_REVIEW: 2, UNVERIFIED: 3 };

@Injectable()
export class CreateGuideUseCase {
  constructor(private readonly guides: GuideRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: GuideMapper) {}
  async execute(c: { userId: string; title: string; summary: string; body: string; topic: GuideTopic; species?: Species | null; ageFromDays?: number | null; ageToDays?: number | null; attachments?: Attachment[] }): Promise<GuideView> {
    const g = Guide.create({ id: this.ids.next(), by: c.userId, now: this.clock.now(), title: c.title, summary: c.summary, body: c.body, topic: c.topic, species: c.species, ageFromDays: c.ageFromDays, ageToDays: c.ageToDays, attachments: c.attachments });
    await this.guides.save(g);
    return this.mapper.detail(g);
  }
}

@Injectable()
export class GuideLoader {
  constructor(private readonly guides: GuideRepository) {}
  /** Un guide non publié n'existe pas pour un lecteur ordinaire. */
  async load(id: string, staff: boolean): Promise<Guide> {
    const g = await this.guides.find(id);
    if (!g || (!staff && !g.isPublished)) throw new GuideNotFoundError();
    return g;
  }
}

@Injectable()
export class GetGuideUseCase {
  constructor(private readonly loader: GuideLoader, private readonly mapper: GuideMapper) {}
  async execute(c: Actor & { guideId: string }): Promise<GuideView> { return this.mapper.detail(await this.loader.load(c.guideId, c.staff)); }
}

@Injectable()
export class ListGuidesUseCase {
  constructor(private readonly guides: GuideRepository, private readonly mapper: GuideMapper) {}
  async execute(c: Actor & { species?: string; topic?: string; verification?: string; q?: string; published?: boolean; page: PageRequest }): Promise<Page<GuideSummaryView>> {
    const published = c.staff ? c.published : true;
    const r = await this.guides.search({ published, species: c.species, topic: c.topic, verification: c.verification, q: c.q }, c.page);
    return { items: r.items.map((g) => this.mapper.summary(g)), meta: r.meta };
  }
}

@Injectable()
export class UpdateGuideUseCase {
  constructor(private readonly loader: GuideLoader, private readonly guides: GuideRepository, private readonly clock: Clock, private readonly mapper: GuideMapper) {}
  async execute(c: { userId: string; guideId: string; title?: string; summary?: string; body?: string; topic?: GuideTopic; species?: Species | null; ageFromDays?: number | null; ageToDays?: number | null; attachments?: Attachment[] }): Promise<GuideView> {
    const g = await this.loader.load(c.guideId, true);
    g.update({ title: c.title, summary: c.summary, body: c.body, topic: c.topic, species: c.species, ageFromDays: c.ageFromDays, ageToDays: c.ageToDays, attachments: c.attachments }, c.userId, this.clock.now());
    await this.guides.save(g);
    return this.mapper.detail(g);
  }
}

@Injectable()
export class SetPublishedUseCase {
  constructor(private readonly loader: GuideLoader, private readonly guides: GuideRepository, private readonly clock: Clock, private readonly mapper: GuideMapper) {}
  async execute(c: { userId: string; guideId: string; published: boolean }): Promise<GuideView> {
    const g = await this.loader.load(c.guideId, true);
    if (c.published) g.publish(c.userId, this.clock.now()); else g.unpublish(c.userId, this.clock.now());
    await this.guides.save(g);
    return this.mapper.detail(g);
  }
}

@Injectable()
export class VerifyGuideUseCase {
  constructor(private readonly loader: GuideLoader, private readonly guides: GuideRepository, private readonly clock: Clock, private readonly mapper: GuideMapper) {}
  async execute(c: { userId: string; guideId: string; status: VerificationStatus; method?: VerificationMethod | null; name?: string | null; contact?: string | null; reference?: string | null; note?: string | null }): Promise<GuideView> {
    const g = await this.loader.load(c.guideId, true);
    const v: Verification = { status: c.status, method: c.method, name: c.name, contact: c.contact, reference: c.reference, note: c.note };
    g.verify(v, c.userId, this.clock.now());
    await this.guides.save(g);
    return this.mapper.detail(g);
  }
}

@Injectable()
export class DeleteGuideUseCase {
  constructor(private readonly loader: GuideLoader, private readonly guides: GuideRepository) {}
  async execute(c: { userId: string; guideId: string }): Promise<void> {
    const g = await this.loader.load(c.guideId, true);
    g.markDeleted(c.userId);
    await this.guides.delete(g);
  }
}

/**
 * Guides adaptés à ce que contient la ferme : espèces élevées et âge des lots actifs.
 * Un guide sans espèce vaut pour tous ; un guide d'une espèce n'apparaît que si la ferme en élève ;
 * un guide limité à un âge n'apparaît que si un lot actif de cette espèce est dans cette tranche.
 */
@Injectable()
export class RecommendGuidesUseCase {
  constructor(private readonly farms: FarmProfilePort, private readonly guides: GuideRepository, private readonly mapper: GuideMapper) {}

  async execute(c: { farmId: string; bearer: string; topic?: string }): Promise<RecommendationsView> {
    const profile = await this.farms.profile(c.farmId, c.bearer);
    const active = profile.batches.filter((b) => b.status === 'ACTIVE');
    const candidates = await this.guides.publishedFor(profile.species);
    const items = candidates.flatMap((g) => {
      if (c.topic && g.snapshot.topic !== c.topic) return [];
      const matched = active.filter((b) => g.fitsBatch(b.species, b.ageDays)).map((b) => b.id);
      if (g.hasAgeRange && matched.length === 0) return [];
      return [{ ...this.mapper.summary(g), matchedBatchIds: g.snapshot.species || g.hasAgeRange ? matched : [] }];
    });
    items.sort((a, b) => rank[a.verification.status] - rank[b.verification.status] || a.title.localeCompare(b.title, 'fr'));
    return { farmId: profile.farmId, species: profile.species, items };
  }
}
