import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContext { correlationId: string; userId?: string }
const storage = new AsyncLocalStorage<RequestContext>();

/** Contexte de la requête en cours (identifiant de corrélation, utilisateur), sans le passer de fonction en fonction. */
export const RequestContextStore = {
  run: <T>(ctx: RequestContext, fn: () => T): T => storage.run(ctx, fn),
  get: (): RequestContext | undefined => storage.getStore(),
  correlationId: (): string | undefined => storage.getStore()?.correlationId,
  setUser: (userId: string) => { const s = storage.getStore(); if (s) s.userId = userId; },
};
export const CORRELATION_HEADER = 'x-correlation-id';
