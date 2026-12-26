import { Injectable } from '@nestjs/common';
import type { Guide } from '../domain/guide.entity';
import { GuideSummaryView, GuideView, VerificationView } from './views';

@Injectable()
export class GuideMapper {
  private verification(g: Guide): VerificationView {
    const s = g.snapshot;
    return { status: s.verificationStatus, method: s.verificationMethod, verifierName: s.verifierName, verifierContact: s.verifierContact, standardReference: s.standardReference, note: s.verificationNote, verifiedAt: s.verifiedAt?.toISOString() ?? null };
  }
  summary(g: Guide): GuideSummaryView {
    const s = g.snapshot;
    return { id: s.id, title: s.title, summary: s.summary, topic: s.topic, species: s.species, ageFromDays: s.ageFromDays, ageToDays: s.ageToDays, published: s.published, verification: this.verification(g), version: s.version, updatedAt: s.updatedAt.toISOString() };
  }
  detail(g: Guide): GuideView {
    const s = g.snapshot;
    return { ...this.summary(g), body: s.body, attachments: s.attachments, publishedAt: s.publishedAt?.toISOString() ?? null, createdAt: s.createdAt.toISOString() };
  }
}
