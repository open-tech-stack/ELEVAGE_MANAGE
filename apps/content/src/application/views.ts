import type { GuideTopic, Species, VerificationMethod, VerificationStatus } from '@elevage/contracts';

export interface GuideSummaryView {
  id: string; title: string; summary: string; topic: GuideTopic; species: Species | null; ageFromDays: number | null; ageToDays: number | null; published: boolean;
  verification: VerificationView; version: number; updatedAt: string;
}
export interface VerificationView {
  status: VerificationStatus; method: VerificationMethod | null; verifierName: string | null; verifierContact: string | null; standardReference: string | null; note: string | null; verifiedAt: string | null;
}
export interface GuideView extends GuideSummaryView { body: string; attachments: Array<{ name: string; url: string }>; publishedAt: string | null; createdAt: string }
export interface RecommendedGuideView extends GuideSummaryView { matchedBatchIds: string[] }
export interface RecommendationsView { farmId: string; species: Species[]; items: RecommendedGuideView[] }
