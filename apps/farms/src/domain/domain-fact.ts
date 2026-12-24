export interface DomainFact<T extends string = string, P = Record<string, unknown>> { type: T; payload: P; actorId?: string | null }
