import { DomainError, ConflictError, NotFoundError, ValidationError } from '@elevage/common';
import { ErrorCode } from '@elevage/contracts';

export class InvalidCredentialsError extends DomainError {
  constructor(attemptsLeft?: number) { super(ErrorCode.InvalidCredentials, 'Numéro ou code incorrect', 401, attemptsLeft === undefined ? undefined : { attemptsLeft }); }
}
export class AccountLockedError extends DomainError {
  constructor(retryAfterSeconds: number) { super(ErrorCode.AccountLocked, 'Trop d\u2019essais : compte verrouillé temporairement', 423, { retryAfterSeconds }); }
}
export class AccountBlockedError extends DomainError {
  constructor(reason: string | null) { super(ErrorCode.AccountBlocked, `Compte bloqué${reason ? ` : ${reason}` : ''}`, 403, { reason }); }
}
export class InvalidRefreshTokenError extends DomainError {
  constructor() { super(ErrorCode.InvalidRefreshToken, 'Session expirée, reconnectez-vous', 401); }
}
export class PhoneAlreadyUsedError extends ConflictError {
  constructor() { super('Ce numéro est déjà utilisé', ErrorCode.PhoneAlreadyUsed); }
}
export class UserNotFoundError extends NotFoundError {
  constructor() { super('Utilisateur introuvable', ErrorCode.UserNotFound); }
}
export class InvalidPhoneError extends ValidationError {
  constructor() { super('Numéro de téléphone invalide', ErrorCode.InvalidPhone); }
}
export class InvalidCodeFormatError extends ValidationError {
  constructor(length: number) { super(`Le code doit comporter ${length} chiffres`, ErrorCode.InvalidCode); }
}
export class CannotBlockSelfError extends DomainError {
  constructor() { super(ErrorCode.CannotBlockSelf, 'Vous ne pouvez pas bloquer votre propre compte', 400); }
}
