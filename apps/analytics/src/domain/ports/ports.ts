import type { Page } from '@elevage/contracts';
import type { ActivityRecord } from '../activity';

export interface PageRequest { page: number; pageSize: number }
export interface Period { from: Date; to: Date }
export interface CountQuery extends Period { farmId?: string; excludePrefixes?: readonly string[]; type?: string }
export interface TypeCount { type: string; count: number }
export interface DayTypeCount { day: string; type: string; count: number }
export interface AuditFilter { type?: string; actorId?: string; farmId?: string; from?: Date; to?: Date; excludePrefixes?: readonly string[] }
export interface AuditRow extends ActivityRecord { id: string; recordedAt: Date }

export abstract class ActivityRepository {
  /** Faux si cet événement a déjà été enregistré (livré deux fois) : rien n'est alors recompté. */
  abstract record(r: ActivityRecord, id: string): Promise<boolean>;
  abstract totals(q: CountQuery): Promise<TypeCount[]>;
  abstract daily(q: CountQuery): Promise<DayTypeCount[]>;
  abstract activeActors(p: Period, excludePrefixes: readonly string[]): Promise<number>;
  abstract searchAudit(f: AuditFilter, page: PageRequest): Promise<Page<AuditRow>>;
}

export type FarmRole = 'OWNER' | 'SUPERVISOR' | 'AGENT';
export interface FarmAccessInfo { farmId: string; ownerId: string; myRole: FarmRole }
/** Accès à la ferme, lu avec le jeton de l'utilisateur : farms décide qui a le droit de la voir. */
export abstract class FarmPort { abstract access(farmId: string, bearer: string): Promise<FarmAccessInfo> }
