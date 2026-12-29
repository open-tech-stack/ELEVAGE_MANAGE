import { FarmsErrorCode, FinanceErrorCode } from '@elevage/contracts';
import { DomainError, ForbiddenError } from '@elevage/common';

export class ExpenseNotFoundError extends DomainError { constructor() { super(FinanceErrorCode.ExpenseNotFound, 'Dépense introuvable', 404); } }
export class SaleNotFoundError extends DomainError { constructor() { super(FinanceErrorCode.SaleNotFound, 'Vente introuvable', 404); } }
export class PayrollNotFoundError extends DomainError { constructor() { super(FinanceErrorCode.PayrollNotFound, 'Ligne de paie introuvable', 404); } }
export class PayrollAlreadyExistsError extends DomainError { constructor(names: string[]) { super(FinanceErrorCode.PayrollAlreadyExists, 'La paie de ce mois existe déjà pour cette personne', 409, { members: names }); } }
export class PayrollNotPendingError extends DomainError { constructor() { super(FinanceErrorCode.PayrollNotPending, 'Cette paie est déjà payée', 409); } }
export class ExpenseNotPendingError extends DomainError { constructor() { super(FinanceErrorCode.ExpenseNotPending, 'Cette dépense a déjà été traitée', 409); } }
export class MemberNotInFarmError extends DomainError { constructor() { super(FinanceErrorCode.MemberNotInFarm, 'Cette personne ne fait pas partie de la ferme', 422); } }
export class BatchNotInFarmError extends DomainError { constructor() { super(FinanceErrorCode.BatchNotInFarm, 'Ce lot n\u2019appartient pas à la ferme', 422); } }
export class FeatureNotIncludedError extends ForbiddenError { constructor(feature: string) { super('Cette fonction n\u2019est pas incluse dans votre formule', FinanceErrorCode.FeatureNotIncluded, { feature }); } }
export class FinanceNotAllowedError extends ForbiddenError { constructor() { super('Les finances de la ferme sont réservées au propriétaire', FinanceErrorCode.NotAllowed); } }
export class FarmNotFoundError extends DomainError { constructor() { super(FarmsErrorCode.FarmNotFound, 'Ferme introuvable', 404); } }
export class SubscriptionLockedError extends ForbiddenError { constructor(state: string) { super('Abonnement non actif : consultation seulement', FarmsErrorCode.SubscriptionLocked, { state }); } }
