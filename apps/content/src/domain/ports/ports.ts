import type { Page, Species } from '@elevage/contracts';
import type { Guide } from '../guide.entity';
import type { Partner } from '../partner.entity';

export interface PageRequest { page: number; pageSize: number }
export interface GuideFilter { published?: boolean; species?: string; topic?: string; verification?: string; q?: string }

export abstract class GuideRepository {
  abstract find(id: string): Promise<Guide | null>;
  abstract search(filter: GuideFilter, page: PageRequest): Promise<Page<Guide>>;
  /** Guides publiés pour toutes les espèces ou pour l'une de celles données. */
  abstract publishedFor(species: Species[]): Promise<Guide[]>;
  abstract save(g: Guide): Promise<void>;
  abstract delete(g: Guide): Promise<void>;
}

export interface FarmContentProfile {
  farmId: string; species: Species[]; hasActiveBatches: boolean;
  batches: Array<{ id: string; species: Species; status: string; ageDays: number }>;
}
/** Contenu de la ferme, lu avec le jeton de l'utilisateur : farms décide s'il a le droit de la voir. */
export abstract class FarmProfilePort { abstract profile(farmId: string, bearer: string): Promise<FarmContentProfile> }

export interface PartnerFilter { visible?: boolean; kind?: string; species?: string }
export abstract class PartnerRepository {
  abstract find(id: string): Promise<Partner | null>;
  abstract list(filter: PartnerFilter): Promise<Partner[]>;
  abstract save(p: Partner): Promise<void>;
  abstract delete(id: string): Promise<void>;
}

export interface ProgressRow { guideId: string; score: number | null; readAt: Date }
export abstract class ProgressRepository {
  abstract mine(userId: string): Promise<ProgressRow[]>;
  /** Marque le guide comme lu ; le score gardé est le meilleur obtenu. */
  abstract record(userId: string, guideId: string, score: number | undefined, now: Date): Promise<ProgressRow>;
}
