import type { Entitlements, Page } from '@elevage/contracts';
import type { Care } from '../care.entity';
import type { Incident } from '../incident.entity';
import type { Mortality } from '../mortality.entity';

export interface PageRequest { page: number; pageSize: number }

export interface IncidentFilter { farmId: string; status?: string; batchId?: string; severity?: string; category?: string }
export abstract class IncidentRepository {
  abstract find(id: string): Promise<Incident | null>;
  abstract search(filter: IncidentFilter, page: PageRequest): Promise<Page<Incident>>;
  abstract countOpen(farmId: string): Promise<{ open: number; openHigh: number }>;
  abstract save(incident: Incident): Promise<void>;
  abstract delete(incident: Incident): Promise<void>;
  abstract deleteByFarm(farmId: string): Promise<number>;
  /** Un lot supprimé : les incidents restent, sans lot. */
  abstract detachBatch(batchId: string): Promise<number>;
}

export interface MortalityFilter { farmId: string; batchId?: string; cause?: string; from?: Date; to?: Date }
export interface BatchLosses { batchId: string; total: number; since: number }
export interface IncidentCommentRecord { id: string; incidentId: string; farmId: string; authorId: string; text: string | null; photo: string | null; createdAt: Date }
export abstract class IncidentCommentRepository {
  abstract add(c: IncidentCommentRecord): Promise<void>;
  abstract listByIncident(incidentId: string): Promise<IncidentCommentRecord[]>;
  /** Discussions de la ferme, les plus anciennes d'abord. */
  abstract listByFarm(farmId: string, limit: number): Promise<IncidentCommentRecord[]>;
}

export abstract class MortalityRepository {
  abstract find(id: string): Promise<Mortality | null>;
  abstract search(filter: MortalityFilter, page: PageRequest): Promise<Page<Mortality>>;
  abstract totalForBatch(batchId: string): Promise<number>;
  /** Pertes cumulées par lot, et celles survenues depuis `since`. */
  abstract lossesByBatch(farmId: string, since: Date): Promise<BatchLosses[]>;
  abstract save(m: Mortality): Promise<void>;
  abstract delete(m: Mortality): Promise<void>;
  abstract deleteByFarm(farmId: string): Promise<number>;
  abstract deleteByBatch(batchId: string): Promise<number>;
}

export interface CareFilter { farmId: string; batchId?: string; kind?: string; from?: Date; to?: Date }
export abstract class CareRepository {
  abstract find(id: string): Promise<Care | null>;
  abstract search(filter: CareFilter, page: PageRequest): Promise<Page<Care>>;
  /** Soins dont le délai d'attente n'est pas écoulé à la date donnée. */
  abstract activeWithdrawals(farmId: string, today: Date): Promise<Care[]>;
  /** Rappels (vaccins) à faire d'ici `until`, y compris en retard. */
  abstract followUpsDue(farmId: string, until: Date): Promise<Care[]>;
  /** Un nouveau soin du même produit pour le même lot clôt les rappels précédents. */
  abstract closeFollowUps(farmId: string, batchId: string | null, productName: string): Promise<number>;
  abstract save(c: Care): Promise<void>;
  abstract delete(c: Care): Promise<void>;
  abstract deleteByFarm(farmId: string): Promise<number>;
  abstract deleteByBatch(batchId: string): Promise<number>;
}

export type FarmRole = 'OWNER' | 'SUPERVISOR' | 'AGENT';
export interface FarmAccessInfo { farmId: string; ownerId: string; myRole: FarmRole }
export interface BatchInfo { id: string; name: string; initialCount: number; startedOn: Date; active: boolean }

/** Accès à la ferme, lus avec le jeton de l'utilisateur : le service farms décide qui a le droit de la voir. */
export abstract class FarmPort {
  abstract access(farmId: string, bearer: string): Promise<FarmAccessInfo>;
  abstract batches(farmId: string, bearer: string): Promise<BatchInfo[]>;
}

export abstract class EntitlementsPort { abstract get(ownerId: string): Promise<Entitlements> }
