import type { Entitlements, Page } from '@elevage/contracts';
import type { Task } from '../task.entity';

export interface TaskFilter {
  farmId?: string; assigneeId?: string; status?: string; batchId?: string; category?: string;
  /** Seulement les tâches à faire dont l'échéance est passée. */
  overdueBefore?: Date; dueFrom?: Date; dueTo?: Date; completedFrom?: Date;
}
export interface PageRequest { page: number; pageSize: number }

export abstract class TaskRepository {
  abstract find(id: string): Promise<Task | null>;
  abstract search(filter: TaskFilter, page: PageRequest): Promise<Page<Task>>;
  abstract count(filter: TaskFilter): Promise<number>;
  /** Enregistre plusieurs tâches et leurs événements dans la même transaction (tâche terminée + prochaine occurrence). */
  abstract save(...tasks: Task[]): Promise<void>;
  abstract delete(task: Task): Promise<void>;
  /** Un membre quitte la ferme : ses tâches à faire n'ont plus de responsable. */
  abstract unassignMember(farmId: string, userId: string): Promise<number>;
  abstract deleteByFarm(farmId: string): Promise<number>;
}

export type FarmRole = 'OWNER' | 'SUPERVISOR' | 'AGENT';
export interface FarmAccessInfo { farmId: string; ownerId: string; myRole: FarmRole }
export interface TeamMember { userId: string; name: string; active: boolean }

/** Accès à la ferme, lus avec le jeton de l'utilisateur : le service farms décide qui a le droit de la voir. */
export abstract class FarmPort {
  abstract access(farmId: string, bearer: string): Promise<FarmAccessInfo>;
  abstract members(farmId: string, bearer: string): Promise<TeamMember[]>;
  abstract batchIds(farmId: string, bearer: string): Promise<string[]>;
  /** Propriétaire et superviseurs actifs (appel interne) : ceux qui valident. */
  abstract managerIds(farmId: string): Promise<string[]>;
}

export abstract class EntitlementsPort { abstract get(ownerId: string): Promise<Entitlements> }
