/** Codes d'erreur stables : le frontend s'appuie dessus, jamais sur le texte. */
export const ErrorCode = {
  Validation: 'VALIDATION_ERROR',
  Unauthorized: 'UNAUTHORIZED',
  Forbidden: 'FORBIDDEN',
  NotFound: 'NOT_FOUND',
  Conflict: 'CONFLICT',
  RateLimited: 'RATE_LIMITED',
  Internal: 'INTERNAL_ERROR',
  ServiceUnavailable: 'SERVICE_UNAVAILABLE',
  InvalidCredentials: 'INVALID_CREDENTIALS',
  AccountLocked: 'ACCOUNT_LOCKED',
  AccountBlocked: 'ACCOUNT_BLOCKED',
  PhoneAlreadyUsed: 'PHONE_ALREADY_USED',
  InvalidRefreshToken: 'INVALID_REFRESH_TOKEN',
  InvalidCode: 'INVALID_CODE_FORMAT',
  CannotBlockSelf: 'CANNOT_BLOCK_SELF',
  UserNotFound: 'USER_NOT_FOUND',
  InvalidPhone: 'INVALID_PHONE',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Forme unique des erreurs renvoyées par tous les services. */
export interface ApiError {
  statusCode: number;
  code: ErrorCode | string;
  message: string;
  details?: unknown;
  correlationId?: string;
  path?: string;
  timestamp: string;
}
