import { Injectable } from '@nestjs/common';
import { AssigneeNotInFarmError, BatchNotInFarmError, SubscriptionLockedError, TaskNotAllowedError, TaskNotFoundError } from '../../domain/errors';
import { EntitlementsPort, FarmAccessInfo, FarmPort, TaskRepository } from '../../domain/ports/ports';
import { Assignee, Task } from '../../domain/task.entity';

export interface TaskContext { task: Task; farm: FarmAccessInfo }

/** Qui peut voir ou modifier quoi. Propriétaire et superviseurs gèrent ; un agent ne voit et ne termine que ses propres tâches. */
@Injectable()
export class TaskAccess {
  constructor(private readonly farms: FarmPort, private readonly entitlements: EntitlementsPort, private readonly tasks: TaskRepository) {}

  /** Toute personne ayant accès à la ferme (propriétaire, superviseur, agent). */
  farm(farmId: string, bearer: string): Promise<FarmAccessInfo> { return this.farms.access(farmId, bearer); }

  async manager(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const farm = await this.farms.access(farmId, bearer);
    if (farm.myRole === 'AGENT') throw new TaskNotAllowedError();
    return farm;
  }

  /** Charge une tâche visible par l'utilisateur ; sinon elle est « introuvable ». */
  async visibleTask(taskId: string, userId: string, bearer: string): Promise<TaskContext> {
    const task = await this.tasks.find(taskId);
    if (!task) throw new TaskNotFoundError();
    let farm: FarmAccessInfo;
    try { farm = await this.farms.access(task.farmId, bearer); } catch { throw new TaskNotFoundError(); }
    if (farm.myRole === 'AGENT' && !task.isAssignedTo(userId)) throw new TaskNotFoundError();
    return { task, farm };
  }

  async writable(ownerId: string): Promise<void> {
    const e = await this.entitlements.get(ownerId);
    if (e.locked) throw new SubscriptionLockedError(e.state);
  }

  /** L'assigné doit être le propriétaire ou un membre actif de la ferme. */
  async assignee(farm: FarmAccessInfo, userId: string, bearer: string): Promise<Assignee> {
    if (userId === farm.ownerId) return { id: userId, name: 'Propriétaire' };
    const m = (await this.farms.members(farm.farmId, bearer)).find((x) => x.userId === userId && x.active);
    if (!m) throw new AssigneeNotInFarmError();
    return { id: m.userId, name: m.name };
  }

  /** Qui doit être prévenu d'une tâche à valider. Si farms ne répond pas, on prévient au moins le propriétaire : l'envoi de l'agent n'échoue pas pour autant. */
  async managers(farm: FarmAccessInfo): Promise<string[]> {
    try { return await this.farms.managerIds(farm.farmId); } catch { return [farm.ownerId]; }
  }

  async batch(farm: FarmAccessInfo, batchId: string, bearer: string): Promise<void> {
    if (!(await this.farms.batchIds(farm.farmId, bearer)).includes(batchId)) throw new BatchNotInFarmError();
  }
}
