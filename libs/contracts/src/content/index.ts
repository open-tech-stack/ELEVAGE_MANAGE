/** Guides d'élevage, rédigés et vérifiés par Open Numeric, proposés selon ce que contient la ferme. */
export const GuideTopic = {
  Feeding: 'FEEDING', Housing: 'HOUSING', Water: 'WATER', Biosecurity: 'BIOSECURITY', HealthPrevention: 'HEALTH_PREVENTION', Management: 'MANAGEMENT', Finance: 'FINANCE', Other: 'OTHER',
} as const;
export type GuideTopic = (typeof GuideTopic)[keyof typeof GuideTopic];

/** Vérifié (vétérinaire nommé avec contact, ou Open Numeric avec justificatif de norme), en attente, à vérifier, non vérifié. */
export const VerificationStatus = { Verified: 'VERIFIED', Pending: 'PENDING', ToReview: 'TO_REVIEW', Unverified: 'UNVERIFIED' } as const;
export type VerificationStatus = (typeof VerificationStatus)[keyof typeof VerificationStatus];

export const VerificationMethod = { Veterinarian: 'VETERINARIAN', Standard: 'STANDARD' } as const;
export type VerificationMethod = (typeof VerificationMethod)[keyof typeof VerificationMethod];

export const ContentEvents = {
  GuidePublished: 'content.guide.published',
  GuideUnpublished: 'content.guide.unpublished',
  GuideVerificationChanged: 'content.guide.verification-changed',
  GuideDeleted: 'content.guide.deleted',
} as const;
