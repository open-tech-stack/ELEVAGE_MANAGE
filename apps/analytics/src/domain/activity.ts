import type { DomainEvent } from '@elevage/contracts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Trace d'un événement : qui, quoi, où, quand. Jamais de montant, de salaire ni de texte libre. */
export interface ActivityRecord {
  eventId: string; type: string; actorId: string | null; farmId: string | null; refs: Record<string, string>; occurredAt: Date;
}

/** Ne garde du contenu de l'événement que les identifiants (clés finissant par « Id »), pour retrouver l'objet concerné. */
export function recordFor(event: DomainEvent): ActivityRecord {
  const refs: Record<string, string> = {};
  const payload = (event.payload ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(payload)) if (/Id$/.test(k) && typeof v === 'string' && UUID.test(v)) refs[k] = v;
  const farmId = event.farmId ?? refs.farmId ?? null;
  const at = new Date(event.occurredAt);
  return { eventId: event.id, type: event.type, actorId: event.actorId && UUID.test(event.actorId) ? event.actorId : null, farmId: farmId && UUID.test(farmId) ? farmId : null, refs, occurredAt: Number.isNaN(at.getTime()) ? new Date() : at };
}

/** Types d'événements non montrés à Open Numeric : la plateforme ne lit pas les finances des fermes. */
export const PLATFORM_HIDDEN_PREFIXES: readonly string[] = ['finance.'];
/** Types qu'un superviseur ne voit pas dans les statistiques de la ferme (réservés au propriétaire). */
export const OWNER_ONLY_PREFIXES: readonly string[] = ['finance.'];
