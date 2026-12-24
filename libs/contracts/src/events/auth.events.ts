import type { DomainEvent } from './domain-event';

/** Aucun événement ne contient de code d'accès. */
export const AuthEvents = {
  UserRegistered: 'auth.user.registered',
  OwnerCreatedByPlatform: 'auth.user.owner-created',
  UserLoggedIn: 'auth.user.logged-in',
  AccountLocked: 'auth.user.locked',
  UserBlocked: 'auth.user.blocked',
  UserUnblocked: 'auth.user.unblocked',
  UserFlagged: 'auth.user.flagged',
  UserCodeReset: 'auth.user.code-reset',
} as const;
export type AuthEventType = (typeof AuthEvents)[keyof typeof AuthEvents];

export interface UserRef { userId: string; name: string; phone: string }
export type UserRegisteredEvent = DomainEvent<typeof AuthEvents.UserRegistered, UserRef>;
export type OwnerCreatedEvent = DomainEvent<typeof AuthEvents.OwnerCreatedByPlatform, UserRef & { createdBy: string }>;
export type UserLoggedInEvent = DomainEvent<typeof AuthEvents.UserLoggedIn, { userId: string; ip: string | null }>;
export type AccountLockedEvent = DomainEvent<typeof AuthEvents.AccountLocked, { userId: string; until: string; suspicious: boolean }>;
export type UserBlockedEvent = DomainEvent<typeof AuthEvents.UserBlocked, { userId: string; reason: string }>;
export type UserUnblockedEvent = DomainEvent<typeof AuthEvents.UserUnblocked, { userId: string }>;
export type UserFlaggedEvent = DomainEvent<typeof AuthEvents.UserFlagged, { userId: string; suspicious: boolean }>;
export type UserCodeResetEvent = DomainEvent<typeof AuthEvents.UserCodeReset, { userId: string }>;
