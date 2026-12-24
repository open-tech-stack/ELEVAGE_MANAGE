import { ConflictError, DomainError, NotFoundError, ValidationError } from '@elevage/common';
import { BillingErrorCode } from '@elevage/contracts';

export class PlanNotFoundError extends NotFoundError { constructor() { super('Formule introuvable', BillingErrorCode.PlanNotFound); } }
export class PlanInactiveError extends ValidationError { constructor() { super('Cette formule n\u2019est plus proposée', BillingErrorCode.PlanInactive); } }
export class PaymentMethodUnavailableError extends ValidationError { constructor() { super('Moyen de paiement indisponible', BillingErrorCode.PaymentMethodUnavailable); } }
export class AmountMismatchError extends DomainError {
  constructor(expected: number, got: number) { super(BillingErrorCode.AmountMismatch, `Le montant doit être exactement ${expected} F (reçu : ${got} F)`, 422, { expected, got }); }
}
export class PaymentAlreadyPendingError extends ConflictError { constructor() { super('Une déclaration de paiement est déjà en attente de vérification', BillingErrorCode.PaymentAlreadyPending); } }
export class PaymentNotFoundError extends NotFoundError { constructor() { super('Paiement introuvable', BillingErrorCode.PaymentNotFound); } }
export class PaymentNotPendingError extends ConflictError { constructor() { super('Ce paiement a déjà été traité', BillingErrorCode.PaymentNotPending); } }
export class ReferenceAlreadyUsedError extends ConflictError { constructor() { super('Cette référence de transaction a déjà servi pour un autre paiement', BillingErrorCode.ReferenceAlreadyUsed); } }
export class SubscriptionNotFoundError extends NotFoundError { constructor() { super('Aucun abonnement pour ce propriétaire', BillingErrorCode.SubscriptionNotFound); } }
export class InvalidSubscriptionStateError extends ConflictError { constructor(message: string) { super(message, BillingErrorCode.InvalidSubscriptionState); } }
