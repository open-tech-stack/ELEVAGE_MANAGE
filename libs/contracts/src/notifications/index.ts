export const NotificationKind = {
  PaymentVerified: 'PAYMENT_VERIFIED', PaymentRejected: 'PAYMENT_REJECTED', SubscriptionExpiring: 'SUBSCRIPTION_EXPIRING', SubscriptionExpired: 'SUBSCRIPTION_EXPIRED',
  TaskAssigned: 'TASK_ASSIGNED', TaskSubmitted: 'TASK_SUBMITTED', TaskReviewed: 'TASK_REVIEWED', IncidentHigh: 'INCIDENT_HIGH', AddedToFarm: 'ADDED_TO_FARM',
  ExpenseToReview: 'EXPENSE_TO_REVIEW', ExpenseReviewed: 'EXPENSE_REVIEWED', PayrollPaid: 'PAYROLL_PAID',
} as const;
export type NotificationKind = (typeof NotificationKind)[keyof typeof NotificationKind];

export const AnnouncementLevel = { Info: 'INFO', Warning: 'WARNING', Critical: 'CRITICAL' } as const;
export type AnnouncementLevel = (typeof AnnouncementLevel)[keyof typeof AnnouncementLevel];

/** Nature du message : sert à l'icône et au tri dans l'application. */
export const AnnouncementKind = { Info: 'INFO', Maintenance: 'MAINTENANCE', Incident: 'INCIDENT', Server: 'SERVER', Fire: 'FIRE' } as const;
export type AnnouncementKind = (typeof AnnouncementKind)[keyof typeof AnnouncementKind];
/** À qui s'adresse le message : tous, ou seulement les propriétaires, superviseurs ou agents. */
export const AnnouncementAudience = { All: 'ALL', Admin: 'ADMIN', Supervisor: 'SUPERVISOR', Agent: 'AGENT' } as const;
export type AnnouncementAudience = (typeof AnnouncementAudience)[keyof typeof AnnouncementAudience];

export const SmsStatus = { Sent: 'SENT', Failed: 'FAILED', Skipped: 'SKIPPED' } as const;
export type SmsStatus = (typeof SmsStatus)[keyof typeof SmsStatus];
