import { ContentErrorCode, FarmsErrorCode } from '@elevage/contracts';
import { DomainError } from '@elevage/common';

export class GuideNotFoundError extends DomainError { constructor() { super(ContentErrorCode.GuideNotFound, 'Guide introuvable', 404); } }
export class VerificationEvidenceRequiredError extends DomainError {
  constructor(message: string) { super(ContentErrorCode.VerificationEvidenceRequired, message, 422); }
}
export class FarmNotFoundError extends DomainError { constructor() { super(FarmsErrorCode.FarmNotFound, 'Ferme introuvable', 404); } }
export class PartnerNotFoundError extends DomainError { constructor() { super(ContentErrorCode.PartnerNotFound, 'Partenaire introuvable', 404); } }
