import { ErrorCode, FarmsErrorCode } from '@elevage/contracts';
import { DomainError, ForbiddenError } from '@elevage/common';

export class FarmNotFoundError extends DomainError { constructor() { super(FarmsErrorCode.FarmNotFound, 'Ferme introuvable', 404); } }
export class MemberNotFoundError extends DomainError { constructor() { super(FarmsErrorCode.MemberNotFound, 'Membre introuvable', 404); } }
export class BatchNotFoundError extends DomainError { constructor() { super(FarmsErrorCode.BatchNotFound, 'Lot introuvable', 404); } }
export class LastFarmError extends DomainError { constructor() { super(FarmsErrorCode.LastFarm, 'Vous devez garder au moins une ferme', 409); } }
export class FarmHasActiveBatchesError extends DomainError { constructor(n: number) { super(FarmsErrorCode.FarmHasActiveBatches, 'Clôturez les lots en cours avant de supprimer la ferme', 409, { activeBatches: n }); } }
export class MemberAlreadyInFarmError extends DomainError { constructor() { super(FarmsErrorCode.MemberAlreadyInFarm, 'Cette personne fait déjà partie de la ferme', 409); } }
export class OwnerCannotBeMemberError extends DomainError { constructor() { super(FarmsErrorCode.OwnerCannotBeMember, 'Le propriétaire ne peut pas être ajouté comme membre', 409); } }
export class BatchClosedError extends DomainError { constructor() { super(FarmsErrorCode.BatchClosed, 'Ce lot est clôturé', 409); } }
export class PlanLimitReachedError extends DomainError {
  constructor(resource: string, limit: number, current: number) { super(FarmsErrorCode.PlanLimitReached, `Limite de votre formule atteinte (${resource} : ${limit})`, 422, { resource, limit, current }); }
}
export class SubscriptionLockedError extends ForbiddenError {
  constructor(state: string) { super('Abonnement non actif : consultation seulement', FarmsErrorCode.SubscriptionLocked, { state }); }
}
export class AccountServiceError extends DomainError { constructor(message: string) { super(FarmsErrorCode.AccountServiceFailed, message, 502); } }
export { ErrorCode };
