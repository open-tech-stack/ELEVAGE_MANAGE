import { ErrorCode } from '@elevage/contracts';

/** Erreur métier : indépendante de HTTP. Le filtre global la traduit. */
export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode | string,
    message: string,
    public readonly status: number = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}
export class NotFoundError extends DomainError {
  constructor(message = 'Ressource introuvable', code: ErrorCode | string = ErrorCode.NotFound) { super(code, message, 404); }
}
export class ConflictError extends DomainError {
  constructor(message: string, code: ErrorCode | string = ErrorCode.Conflict) { super(code, message, 409); }
}
export class UnauthorizedError extends DomainError {
  constructor(message = 'Authentification requise', code: ErrorCode | string = ErrorCode.Unauthorized, details?: unknown) { super(code, message, 401, details); }
}
export class ForbiddenError extends DomainError {
  constructor(message = 'Accès refusé', code: ErrorCode | string = ErrorCode.Forbidden, details?: unknown) { super(code, message, 403, details); }
}
export class ValidationError extends DomainError {
  constructor(message: string, code: ErrorCode | string = ErrorCode.Validation, details?: unknown) { super(code, message, 400, details); }
}
/** La ferme a été suspendue par Open Numeric : plus aucune action tant que la suspension dure. Les services le renvoient tel quel à l'utilisateur. */
export class FarmSuspendedError extends DomainError {
  constructor(message = 'Cette ferme est suspendue par Open Numeric', details?: unknown) { super('FARM_SUSPENDED', message, 423, details); }
}
export class ServiceUnavailableError extends DomainError {
  constructor(message = 'Service momentanément indisponible', details?: unknown) { super(ErrorCode.ServiceUnavailable, message, 503, details); }
}
