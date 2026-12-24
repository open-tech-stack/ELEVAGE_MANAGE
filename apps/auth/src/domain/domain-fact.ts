/**
 * Fait métier enregistré par l'entité. Le dépôt l'enveloppe (identifiant, date, corrélation) et l'écrit dans l'outbox,
 * dans la même transaction que l'entité : pas d'événement perdu, pas d'événement sans donnée.
 */
export interface DomainFact<T extends string = string, P = Record<string, unknown>> { type: T; payload: P; actorId?: string | null }
