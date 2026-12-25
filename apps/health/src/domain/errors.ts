import { FarmsErrorCode, HealthErrorCode } from '@elevage/contracts';
import { DomainError, ForbiddenError } from '@elevage/common';

export class IncidentNotFoundError extends DomainError { constructor() { super(HealthErrorCode.IncidentNotFound, 'Incident introuvable', 404); } }
export class IncidentNotOpenError extends DomainError { constructor() { super(HealthErrorCode.IncidentNotOpen, 'Cet incident est déjà résolu', 409); } }
export class MortalityNotFoundError extends DomainError { constructor() { super(HealthErrorCode.MortalityNotFound, 'Enregistrement de mortalité introuvable', 404); } }
export class CareNotFoundError extends DomainError { constructor() { super(HealthErrorCode.CareNotFound, 'Soin introuvable', 404); } }
export class BatchNotInFarmError extends DomainError { constructor() { super(HealthErrorCode.BatchNotInFarm, 'Ce lot n\u2019appartient pas à la ferme', 422); } }
export class BatchClosedError extends DomainError { constructor() { super(HealthErrorCode.BatchClosed, 'Ce lot est clôturé', 422); } }
export class MortalityExceedsBatchError extends DomainError {
  constructor(remaining: number) { super(HealthErrorCode.MortalityExceedsBatch, 'Le total des pertes dépasserait l\u2019effectif du lot', 422, { remaining }); }
}
export class HealthNotAllowedError extends ForbiddenError { constructor() { super('Action réservée au propriétaire et aux superviseurs', HealthErrorCode.NotAllowed); } }
export class FarmNotFoundError extends DomainError { constructor() { super(FarmsErrorCode.FarmNotFound, 'Ferme introuvable', 404); } }
export class SubscriptionLockedError extends ForbiddenError { constructor(state: string) { super('Abonnement non actif : consultation seulement', FarmsErrorCode.SubscriptionLocked, { state }); } }
