import { AiErrorCode, FarmsErrorCode } from '@elevage/contracts';
import { DomainError, ForbiddenError } from '@elevage/common';

export class AiQuotaReachedError extends DomainError {
  constructor(limit: number, used: number, resetsOn: string) { super(AiErrorCode.QuotaReached, 'Quota mensuel de questions atteint', 429, { limit, used, resetsOn }); }
}
export class AiFeatureNotIncludedError extends ForbiddenError { constructor() { super('L\u2019assistant n\u2019est pas inclus dans votre formule', AiErrorCode.FeatureNotIncluded); } }
export class AiLockedError extends ForbiddenError { constructor(state: string) { super('Abonnement non actif : assistant indisponible', FarmsErrorCode.SubscriptionLocked, { state }); } }
/** 424 et non 503 : c'est le modèle externe qui manque, pas ce service ; la passerelle ne doit pas le considérer comme éteint. */
export class AiUnavailableError extends DomainError { constructor(reason: string) { super(AiErrorCode.Unavailable, 'L\u2019assistant est momentanément indisponible, réessayez plus tard', 424, { reason }); } }
export class AiNotConfiguredError extends DomainError { constructor() { super(AiErrorCode.NotConfigured, 'L\u2019assistant n\u2019est pas encore configuré', 501); } }
export class FarmUnreachableError extends DomainError { constructor() { super(FarmsErrorCode.FarmNotFound, 'Ferme introuvable', 404); } }
