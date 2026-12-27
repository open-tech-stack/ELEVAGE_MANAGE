import { AnalyticsErrorCode } from '@elevage/contracts';
import { DomainError } from '@elevage/common';

export class FarmNotFoundError extends DomainError { constructor() { super(AnalyticsErrorCode.FarmNotFound, 'Ferme introuvable', 404); } }
export class AnalyticsNotAllowedError extends DomainError { constructor() { super(AnalyticsErrorCode.AnalyticsNotAllowed, 'Les statistiques de la ferme sont réservées au propriétaire et aux superviseurs', 403); } }
export class InvalidPeriodError extends DomainError { constructor(message: string) { super(AnalyticsErrorCode.InvalidPeriod, message, 400); } }
