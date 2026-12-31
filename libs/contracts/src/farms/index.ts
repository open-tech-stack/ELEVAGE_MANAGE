export const Species = { Broiler: 'BROILER', Catfish: 'CATFISH' } as const;
export type Species = (typeof Species)[keyof typeof Species];

export const MemberRole = { Supervisor: 'SUPERVISOR', Agent: 'AGENT' } as const;
export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole];

/** Fréquence de la rémunération : la paie (finance) s'appuie dessus. */
export const SalaryPeriod = { Monthly: 'MONTHLY', Weekly: 'WEEKLY', Daily: 'DAILY', PerBatch: 'PER_BATCH' } as const;
export type SalaryPeriod = (typeof SalaryPeriod)[keyof typeof SalaryPeriod];

export const BatchStatus = { Active: 'ACTIVE', Closed: 'CLOSED' } as const;
export type BatchStatus = (typeof BatchStatus)[keyof typeof BatchStatus];

export const FarmEvents = {
  FarmCreated: 'farms.farm.created',
  FarmUpdated: 'farms.farm.updated',
  FarmDeleted: 'farms.farm.deleted',
  FarmSuspended: 'farms.farm.suspended',
  FarmResumed: 'farms.farm.resumed',
  MemberAdded: 'farms.member.added',
  MemberUpdated: 'farms.member.updated',
  MemberRemoved: 'farms.member.removed',
  BatchStarted: 'farms.batch.started',
  BatchUpdated: 'farms.batch.updated',
  BatchClosed: 'farms.batch.closed',
  BatchDeleted: 'farms.batch.deleted',
} as const;
