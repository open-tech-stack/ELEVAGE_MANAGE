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

/** Codes propres à la facturation. */
export const BillingErrorCode = {
  PlanNotFound: 'PLAN_NOT_FOUND',
  PlanInactive: 'PLAN_INACTIVE',
  PaymentMethodUnavailable: 'PAYMENT_METHOD_UNAVAILABLE',
  AmountMismatch: 'AMOUNT_MISMATCH',
  PaymentAlreadyPending: 'PAYMENT_ALREADY_PENDING',
  PaymentNotFound: 'PAYMENT_NOT_FOUND',
  PaymentNotPending: 'PAYMENT_NOT_PENDING',
  ReferenceAlreadyUsed: 'REFERENCE_ALREADY_USED',
  SubscriptionNotFound: 'SUBSCRIPTION_NOT_FOUND',
  InvalidSubscriptionState: 'INVALID_SUBSCRIPTION_STATE',
  OwnerNotFound: 'OWNER_NOT_FOUND',
} as const;

export const FarmsErrorCode = {
  FarmNotFound: 'FARM_NOT_FOUND',
  FarmSuspended: 'FARM_SUSPENDED',
  LastFarm: 'LAST_FARM',
  FarmHasActiveBatches: 'FARM_HAS_ACTIVE_BATCHES',
  MemberNotFound: 'MEMBER_NOT_FOUND',
  MemberAlreadyInFarm: 'MEMBER_ALREADY_IN_FARM',
  OwnerCannotBeMember: 'OWNER_CANNOT_BE_MEMBER',
  BatchNotFound: 'BATCH_NOT_FOUND',
  BatchClosed: 'BATCH_CLOSED',
  PlanLimitReached: 'PLAN_LIMIT_REACHED',
  SubscriptionLocked: 'SUBSCRIPTION_LOCKED',
  AccountServiceFailed: 'ACCOUNT_SERVICE_FAILED',
} as const;

export const AiErrorCode = {
  QuotaReached: 'AI_QUOTA_REACHED',
  FeatureNotIncluded: 'FEATURE_NOT_INCLUDED',
  Unavailable: 'AI_UNAVAILABLE',
  NotConfigured: 'AI_NOT_CONFIGURED',
} as const;

export const TasksErrorCode = {
  TaskNotFound: 'TASK_NOT_FOUND',
  TaskNotOpen: 'TASK_NOT_OPEN',
  AssigneeNotInFarm: 'ASSIGNEE_NOT_IN_FARM',
  BatchNotInFarm: 'BATCH_NOT_IN_FARM',
  NotAllowed: 'TASK_NOT_ALLOWED',
  ProofRequired: 'TASK_PROOF_REQUIRED',
  NotPending: 'TASK_NOT_PENDING',
} as const;

export const HealthErrorCode = {
  IncidentNotFound: 'INCIDENT_NOT_FOUND',
  IncidentNotOpen: 'INCIDENT_NOT_OPEN',
  MortalityNotFound: 'MORTALITY_NOT_FOUND',
  CareNotFound: 'CARE_NOT_FOUND',
  BatchNotInFarm: 'BATCH_NOT_IN_FARM',
  BatchClosed: 'BATCH_CLOSED',
  MortalityExceedsBatch: 'MORTALITY_EXCEEDS_BATCH',
  NotAllowed: 'HEALTH_NOT_ALLOWED',
} as const;

export const FinanceErrorCode = {
  ExpenseNotFound: 'EXPENSE_NOT_FOUND',
  SaleNotFound: 'SALE_NOT_FOUND',
  ExpenseNotPending: 'EXPENSE_NOT_PENDING',
  PayrollNotFound: 'PAYROLL_NOT_FOUND',
  PayrollAlreadyExists: 'PAYROLL_ALREADY_EXISTS',
  PayrollNotPending: 'PAYROLL_NOT_PENDING',
  MemberNotInFarm: 'MEMBER_NOT_IN_FARM',
  BatchNotInFarm: 'BATCH_NOT_IN_FARM',
  FeatureNotIncluded: 'FEATURE_NOT_INCLUDED',
  NotAllowed: 'FINANCE_NOT_ALLOWED',
} as const;

export const ContentErrorCode = {
  GuideNotFound: 'GUIDE_NOT_FOUND',
  PartnerNotFound: 'PARTNER_NOT_FOUND',
  VerificationEvidenceRequired: 'VERIFICATION_EVIDENCE_REQUIRED',
} as const;

export const NotificationsErrorCode = {
  NotificationNotFound: 'NOTIFICATION_NOT_FOUND',
  AnnouncementNotFound: 'ANNOUNCEMENT_NOT_FOUND',
} as const;

export const AnalyticsErrorCode = {
  FarmNotFound: 'FARM_NOT_FOUND',
  AnalyticsNotAllowed: 'ANALYTICS_NOT_ALLOWED',
  InvalidPeriod: 'INVALID_PERIOD',
} as const;

export const MediaErrorCode = {
  FileNotFound: 'MEDIA_FILE_NOT_FOUND',
  FileMissing: 'MEDIA_FILE_MISSING',
  TypeNotAllowed: 'MEDIA_TYPE_NOT_ALLOWED',
  TooLarge: 'MEDIA_TOO_LARGE',
  NotAllowed: 'MEDIA_NOT_ALLOWED',
  StorageUnavailable: 'MEDIA_STORAGE_UNAVAILABLE',
} as const;

export const ProductionErrorCode = {
  BatchEventNotFound: 'BATCH_EVENT_NOT_FOUND',
  StockItemNotFound: 'STOCK_ITEM_NOT_FOUND',
  StockInsufficient: 'STOCK_INSUFFICIENT',
  StockItemInUse: 'STOCK_ITEM_NAME_TAKEN',
  BatchNotInFarm: 'BATCH_NOT_IN_FARM',
  BatchClosed: 'BATCH_CLOSED',
  TemplateNotFound: 'PROTOCOL_TEMPLATE_NOT_FOUND',
  ProtocolAlreadyApplied: 'PROTOCOL_ALREADY_APPLIED',
  ProtocolSpeciesMismatch: 'PROTOCOL_SPECIES_MISMATCH',
  NotAllowed: 'PRODUCTION_NOT_ALLOWED',
} as const;
