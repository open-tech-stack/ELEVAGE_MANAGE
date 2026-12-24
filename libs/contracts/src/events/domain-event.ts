/** Enveloppe commune de tous les événements (voir document de conception, chapitre 12). */
export interface DomainEvent<TType extends string = string, TPayload = unknown> {
  id: string;
  type: TType;
  version: number;
  occurredAt: string;
  /** Clé de partition : garantit l'ordre des événements d'une même ferme. */
  farmId: string | null;
  actorId: string | null;
  correlationId?: string;
  payload: TPayload;
}
