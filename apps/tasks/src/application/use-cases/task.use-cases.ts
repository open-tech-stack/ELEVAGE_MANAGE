import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import type { Page, TaskCategory, TaskPriority, TaskProof, TaskRecurrence } from '@elevage/contracts';
import { TaskNotAllowedError, TaskNotFoundError } from '../../domain/errors';
import { PageRequest, TaskFilter, TaskRepository } from '../../domain/ports/ports';
import { Task } from '../../domain/task.entity';
import { TaskMapper } from '../mappers';
import { TaskAccess } from '../services/task-access.service';
import { TaskSummaryView, TaskView } from '../views';

export interface Caller { userId: string; bearer: string }

@Injectable()
export class CreateTaskUseCase {
  constructor(private readonly access: TaskAccess, private readonly tasks: TaskRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: TaskMapper) {}

  async execute(c: Caller & { farmId: string; title: string; description?: string | null; category: TaskCategory; priority?: TaskPriority; dueAt: Date; recurrence?: TaskRecurrence; batchId?: string | null; assigneeId?: string | null; proofRequired?: boolean }): Promise<TaskView> {
    const farm = await this.access.manager(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId);
    if (c.batchId) await this.access.batch(farm, c.batchId, c.bearer);
    const assignee = c.assigneeId ? await this.access.assignee(farm, c.assigneeId, c.bearer) : null;
    const task = Task.create({ id: this.ids.next(), farmId: farm.farmId, ownerId: farm.ownerId, batchId: c.batchId, title: c.title, description: c.description, category: c.category, priority: c.priority, assignee, dueAt: c.dueAt, recurrence: c.recurrence, proofRequired: c.proofRequired, createdBy: c.userId, now: this.clock.now() });
    await this.tasks.save(task);
    return this.mapper.view(task);
  }
}

@Injectable()
export class UpdateTaskUseCase {
  constructor(private readonly access: TaskAccess, private readonly tasks: TaskRepository, private readonly clock: Clock, private readonly mapper: TaskMapper) {}

  async execute(c: Caller & { taskId: string; title?: string; description?: string | null; category?: TaskCategory; priority?: TaskPriority; dueAt?: Date; recurrence?: TaskRecurrence; batchId?: string | null; assigneeId?: string | null; proofRequired?: boolean }): Promise<TaskView> {
    const { task, farm } = await this.access.visibleTask(c.taskId, c.userId, c.bearer);
    if (farm.myRole === 'AGENT') throw new TaskNotAllowedError();
    await this.access.writable(farm.ownerId);
    if (c.batchId) await this.access.batch(farm, c.batchId, c.bearer);
    const assignee = c.assigneeId === undefined ? undefined : c.assigneeId === null ? null : await this.access.assignee(farm, c.assigneeId, c.bearer);
    task.update({ title: c.title, description: c.description, category: c.category, priority: c.priority, dueAt: c.dueAt, recurrence: c.recurrence, batchId: c.batchId, assignee, proofRequired: c.proofRequired }, c.userId, this.clock.now());
    await this.tasks.save(task);
    return this.mapper.view(task);
  }
}

/** L'assigné, un superviseur ou le propriétaire fait la tâche. Si une preuve est demandée, l'envoi d'un agent attend la validation. Une tâche répétée crée sa prochaine occurrence à la fin. */
@Injectable()
export class CompleteTaskUseCase {
  constructor(private readonly access: TaskAccess, private readonly tasks: TaskRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: TaskMapper) {}

  async execute(c: Caller & { taskId: string; note?: string | null; proof?: TaskProof | null }): Promise<{ task: TaskView; next: TaskView | null }> {
    const { task, farm } = await this.access.visibleTask(c.taskId, c.userId, c.bearer);
    await this.access.writable(farm.ownerId);
    const byManager = farm.myRole !== 'AGENT';
    const next = task.complete({ by: c.userId, byManager, managerIds: byManager ? undefined : await this.access.managers(farm), note: c.note, proof: c.proof, now: this.clock.now(), nextId: this.ids.next() });
    await this.tasks.save(...(next ? [task, next] : [task]));
    return { task: this.mapper.view(task), next: next ? this.mapper.view(next) : null };
  }
}

/** L'agent demande de décaler une tâche à faire. */
@Injectable()
export class RequestPostponeUseCase {
  constructor(private readonly access: TaskAccess, private readonly tasks: TaskRepository, private readonly clock: Clock, private readonly mapper: TaskMapper) {}
  async execute(c: Caller & { taskId: string; reason: string; newDueAt: Date }): Promise<TaskView> {
    const { task, farm } = await this.access.visibleTask(c.taskId, c.userId, c.bearer);
    await this.access.writable(farm.ownerId);
    task.requestPostpone({ by: c.userId, managerIds: await this.access.managers(farm), reason: c.reason, newDueAt: c.newDueAt, now: this.clock.now() });
    await this.tasks.save(task);
    return this.mapper.view(task);
  }
}

/** Le responsable tranche : valider ou refuser une tâche envoyée, accepter ou refuser un report. */
@Injectable()
export class ReviewTaskUseCase {
  constructor(private readonly access: TaskAccess, private readonly tasks: TaskRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: TaskMapper) {}
  async execute(c: Caller & { taskId: string; approve: boolean; comment?: string | null }): Promise<{ task: TaskView; next: TaskView | null }> {
    const { task, farm } = await this.access.visibleTask(c.taskId, c.userId, c.bearer);
    if (farm.myRole === 'AGENT') throw new TaskNotAllowedError();
    await this.access.writable(farm.ownerId);
    const now = this.clock.now();
    let next: Task | null = null;
    if (task.snapshot.status === 'POSTPONE_REQUESTED') task.decidePostpone({ by: c.userId, approve: c.approve, comment: c.comment, now });
    else next = task.reviewSubmission({ by: c.userId, approve: c.approve, comment: c.comment, now, nextId: this.ids.next() });
    await this.tasks.save(...(next ? [task, next] : [task]));
    return { task: this.mapper.view(task), next: next ? this.mapper.view(next) : null };
  }
}

@Injectable()
export class CancelTaskUseCase {
  constructor(private readonly access: TaskAccess, private readonly tasks: TaskRepository, private readonly clock: Clock, private readonly mapper: TaskMapper) {}
  async execute(c: Caller & { taskId: string }): Promise<TaskView> {
    const { task, farm } = await this.access.visibleTask(c.taskId, c.userId, c.bearer);
    if (farm.myRole === 'AGENT') throw new TaskNotAllowedError();
    await this.access.writable(farm.ownerId);
    task.cancel(c.userId, this.clock.now());
    await this.tasks.save(task);
    return this.mapper.view(task);
  }
}

@Injectable()
export class DeleteTaskUseCase {
  constructor(private readonly access: TaskAccess, private readonly tasks: TaskRepository) {}
  async execute(c: Caller & { taskId: string }): Promise<void> {
    const { task, farm } = await this.access.visibleTask(c.taskId, c.userId, c.bearer);
    if (farm.myRole === 'AGENT') throw new TaskNotAllowedError();
    await this.access.writable(farm.ownerId);
    task.markDeleted(c.userId);
    await this.tasks.delete(task);
  }
}

@Injectable()
export class GetTaskUseCase {
  constructor(private readonly access: TaskAccess, private readonly mapper: TaskMapper) {}
  async execute(c: Caller & { taskId: string }): Promise<TaskView> { return this.mapper.view((await this.access.visibleTask(c.taskId, c.userId, c.bearer)).task); }
}

export interface ListQuery { status?: string; batchId?: string; category?: string; assigneeId?: string; overdue?: boolean; dueFrom?: Date; dueTo?: Date }

/** Liste des tâches d'une ferme. Un agent ne voit que les siennes, quel que soit le filtre demandé. */
@Injectable()
export class ListTasksUseCase {
  constructor(private readonly access: TaskAccess, private readonly tasks: TaskRepository, private readonly clock: Clock, private readonly mapper: TaskMapper) {}

  async execute(c: Caller & { farmId: string; query: ListQuery; page: PageRequest }): Promise<Page<TaskView>> {
    const farm = await this.access.farm(c.farmId, c.bearer);
    const filter = this.filter({ ...c.query, farmId: c.farmId, assigneeId: farm.myRole === 'AGENT' ? c.userId : c.query.assigneeId });
    const r = await this.tasks.search(filter, c.page);
    return { items: r.items.map((t) => this.mapper.view(t)), meta: r.meta };
  }
  private filter(q: ListQuery & { farmId?: string }): TaskFilter {
    const { overdue, ...rest } = q;
    return { ...rest, ...(overdue && { status: 'TODO', overdueBefore: this.clock.now() }) };
  }
}

/** Mes tâches, toutes fermes confondues (écran d'accueil de l'agent). */
@Injectable()
export class ListMyTasksUseCase {
  constructor(private readonly tasks: TaskRepository, private readonly clock: Clock, private readonly mapper: TaskMapper) {}
  async execute(c: { userId: string; status?: string; overdue?: boolean; page: PageRequest }): Promise<Page<TaskView>> {
    const r = await this.tasks.search({ assigneeId: c.userId, status: c.overdue ? 'TODO' : (c.status ?? 'TODO'), ...(c.overdue && { overdueBefore: this.clock.now() }) }, c.page);
    return { items: r.items.map((t) => this.mapper.view(t)), meta: r.meta };
  }
}

@Injectable()
export class GetSummaryUseCase {
  constructor(private readonly access: TaskAccess, private readonly tasks: TaskRepository, private readonly clock: Clock) {}
  async execute(c: Caller & { farmId: string }): Promise<TaskSummaryView> {
    const farm = await this.access.farm(c.farmId, c.bearer);
    const base = { farmId: c.farmId, ...(farm.myRole === 'AGENT' && { assigneeId: c.userId }) };
    const now = this.clock.now();
    const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const [todo, overdue, dueToday, done] = await Promise.all([
      this.tasks.count({ ...base, status: 'TODO' }),
      this.tasks.count({ ...base, status: 'TODO', overdueBefore: now }),
      this.tasks.count({ ...base, status: 'TODO', dueFrom: startOfDay, dueTo: new Date(startOfDay.getTime() + 86_400_000 - 1) }),
      this.tasks.count({ ...base, status: 'DONE', completedFrom: new Date(now.getTime() - 7 * 86_400_000) }),
    ]);
    return { todo, overdue, dueToday, doneLast7Days: done };
  }
}
export { TaskNotFoundError };
