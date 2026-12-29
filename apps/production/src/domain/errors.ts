import { FarmsErrorCode, ProductionErrorCode as E } from '@elevage/contracts';
import { DomainError, ForbiddenError } from '@elevage/common';

export class BatchEventNotFoundError extends DomainError { constructor() { super(E.BatchEventNotFound, 'Enregistrement introuvable', 404); } }
export class StockItemNotFoundError extends DomainError { constructor() { super(E.StockItemNotFound, 'Article de stock introuvable', 404); } }
export class StockInsufficientError extends DomainError { constructor(available: number, unit: string) { super(E.StockInsufficient, `Stock insuffisant : ${available} ${unit} disponible(s)`, 422, { available }); } }
export class StockNameTakenError extends DomainError { constructor() { super(E.StockItemInUse, 'Un article de stock porte déjà ce nom dans la ferme', 409); } }
export class BatchNotInFarmError extends DomainError { constructor() { super(E.BatchNotInFarm, 'Ce lot n\u2019appartient pas à la ferme', 422); } }
export class BatchClosedError extends DomainError { constructor() { super(E.BatchClosed, 'Ce lot est clôturé', 422); } }
export class TemplateNotFoundError extends DomainError { constructor() { super(E.TemplateNotFound, 'Protocole introuvable', 404); } }
export class ProtocolAlreadyAppliedError extends DomainError { constructor() { super(E.ProtocolAlreadyApplied, 'Le protocole a déjà été appliqué à ce lot', 409); } }
export class ProtocolSpeciesMismatchError extends DomainError { constructor() { super(E.ProtocolSpeciesMismatch, 'Ce protocole ne correspond pas à l\u2019espèce du lot', 422); } }
export class ProductionNotAllowedError extends ForbiddenError { constructor() { super('Action réservée au propriétaire et aux superviseurs', E.NotAllowed); } }
export class FarmNotFoundError extends DomainError { constructor() { super(FarmsErrorCode.FarmNotFound, 'Ferme introuvable', 404); } }
export class SubscriptionLockedError extends ForbiddenError { constructor(state: string) { super('Abonnement non actif : consultation seulement', FarmsErrorCode.SubscriptionLocked, { state }); } }
