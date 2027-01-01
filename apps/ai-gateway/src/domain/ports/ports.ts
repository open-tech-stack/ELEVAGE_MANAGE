import type { Entitlements, Species } from '@elevage/contracts';

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }
export interface Completion { text: string; model: string }

/** Fournisseur de modèle de langage : OpenRouter aujourd'hui, un autre demain, sans toucher au reste. */
export abstract class LlmProvider { abstract complete(messages: ChatMessage[]): Promise<Completion> }

export abstract class EntitlementsPort { abstract get(ownerId: string): Promise<Entitlements> }

export interface FarmContext { farmId: string; ownerId: string; name: string; species: Species[]; batches: Array<{ species: Species; ageDays: number; status: string }> }
/** Contenu de la ferme, lu avec le jeton de l'utilisateur : farms décide s'il y a accès. */
export abstract class FarmContextPort { abstract get(farmId: string, bearer: string): Promise<FarmContext> }

export interface UsageSnapshot { used: number; limit: number }
export abstract class UsageRepository {
  /** Réserve une question de façon atomique : refuse si le plafond est atteint. */
  abstract reserve(ownerId: string, period: string, limit: number): Promise<{ ok: boolean; used: number }>;
  abstract release(ownerId: string, period: string): Promise<void>;
  abstract used(ownerId: string, period: string): Promise<number>;
}

export interface Exchange { id: string; farmId: string | null; question: string; answer: string; filtered: boolean; model: string; rating: number | null; createdAt: Date }
/** Historique personnel : toutes les lectures et écritures sont limitées à l'auteur (userId). */
export abstract class ExchangeRepository {
  abstract add(e: Omit<Exchange, 'id' | 'createdAt' | 'rating'> & { userId: string }, keep: { max: number; since: Date }): Promise<Exchange>;
  abstract list(userId: string, farmId: string | null, limit: number): Promise<Exchange[]>;
  abstract rate(userId: string, id: string, rating: number | null): Promise<boolean>;
  /** Nombres seulement, pour la console : jamais le texte des échanges. */
  abstract ratingCounts(): Promise<{ up: number; down: number; total: number }>;
  abstract clear(userId: string, farmId: string | null): Promise<number>;
}
