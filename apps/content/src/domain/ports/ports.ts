import type { Page, Species } from '@elevage/contracts';
import type { Guide } from '../guide.entity';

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
