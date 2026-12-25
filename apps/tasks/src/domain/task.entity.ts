import { TaskCategory, TaskEvents, TaskPriority, TaskRecurrence, TaskStatus } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { TaskNotOpenError } from './errors';
import type { DomainFact } from './domain-fact';

export interface Assignee { id: string; name: string | null }
export interface TaskProps {
  id: string; farmId: string; ownerId: string; batchId: string | null; title: string; description: string | null; category: TaskCategory; priority: TaskPriority; status: TaskStatus;
  assigneeId: string | null; assigneeName: string | null; dueAt: Date; recurrence: TaskRecurrence; seriesId: string | null; createdBy: string;
  createdAt: Date; updatedAt: Date; completedAt: Date | null; completedBy: string | null; completionNote: string | null;
}
export interface NewTask {
  id: string; farmId: string; ownerId: string; batchId?: string | null; title: string; description?: string | null; category: TaskCategory; priority?: TaskPriority;
  assignee?: Assignee | null; dueAt: Date; recurrence?: TaskRecurrence; createdBy: string; now: Date;
}
const DAY = 86_400_000;

export class Task {
  private facts: DomainFact[] = [];
  private constructor(private props: TaskProps) {}
  static restore(p: TaskProps): Task { return new Task({ ...p }); }

  static create(i: NewTask): Task {
    const recurrence = i.recurrence ?? 'NONE';
    const t = new Task({
      id: i.id, farmId: i.farmId, ownerId: i.ownerId, batchId: i.batchId ?? null, title: Task.title(i.title), description: Task.description(i.description), category: i.category,
      priority: i.priority ?? 'NORMAL', status: 'TODO', assigneeId: i.assignee?.id ?? null, assigneeName: i.assignee?.name ?? null, dueAt: Task.date(i.dueAt),
      recurrence, seriesId: recurrence === 'NONE' ? null : i.id, createdBy: i.createdBy, createdAt: i.now, updatedAt: i.now, completedAt: null, completedBy: null, completionNote: null,
    });
    t.facts.push({ type: TaskEvents.Created, payload: t.eventPayload(), actorId: i.createdBy });
    if (t.props.assigneeId) t.facts.push({ type: TaskEvents.Assigned, payload: t.eventPayload(), actorId: i.createdBy });
    return t;
  }

  get id() { return this.props.id; }
  get farmId() { return this.props.farmId; }
  get snapshot(): Readonly<TaskProps> { return this.props; }
  isOverdue(now: Date): boolean { return this.props.status === 'TODO' && this.props.dueAt.getTime() < now.getTime(); }
  isAssignedTo(userId: string): boolean { return this.props.assigneeId === userId; }

  update(c: { title?: string; description?: string | null; category?: TaskCategory; priority?: TaskPriority; dueAt?: Date; recurrence?: TaskRecurrence; batchId?: string | null; assignee?: Assignee | null }, by: string, now: Date): void {
    this.assertOpen();
    if (c.title !== undefined) this.props.title = Task.title(c.title);
    if (c.description !== undefined) this.props.description = Task.description(c.description);
    if (c.category) this.props.category = c.category;
    if (c.priority) this.props.priority = c.priority;
    if (c.dueAt) this.props.dueAt = Task.date(c.dueAt);
    if (c.recurrence) { this.props.recurrence = c.recurrence; this.props.seriesId = c.recurrence === 'NONE' ? null : (this.props.seriesId ?? this.id); }
    if (c.batchId !== undefined) this.props.batchId = c.batchId;
    const reassigned = c.assignee !== undefined && (c.assignee?.id ?? null) !== this.props.assigneeId;
    if (c.assignee !== undefined) { this.props.assigneeId = c.assignee?.id ?? null; this.props.assigneeName = c.assignee?.name ?? null; }
    this.props.updatedAt = now;
    this.facts.push({ type: TaskEvents.Updated, payload: this.eventPayload(), actorId: by });
    if (reassigned && this.props.assigneeId) this.facts.push({ type: TaskEvents.Assigned, payload: this.eventPayload(), actorId: by });
  }

  /** Termine la tâche. Si elle se répète, renvoie la prochaine occurrence (échéances manquées sautées). */
  complete(i: { by: string; note?: string | null; now: Date; nextId: string }): Task | null {
    this.assertOpen();
    this.props.status = 'DONE'; this.props.completedAt = i.now; this.props.completedBy = i.by; this.props.completionNote = i.note?.trim().slice(0, 500) || null; this.props.updatedAt = i.now;
    this.facts.push({ type: TaskEvents.Completed, payload: { ...this.eventPayload(), completedBy: i.by, onTime: i.now.getTime() <= this.props.dueAt.getTime() }, actorId: i.by });
    if (this.props.recurrence === 'NONE') return null;
    const step = (this.props.recurrence === 'DAILY' ? 1 : 7) * DAY;
    let next = this.props.dueAt.getTime() + step;
    while (next <= i.now.getTime()) next += step;
    return Task.create({
      id: i.nextId, farmId: this.props.farmId, ownerId: this.props.ownerId, batchId: this.props.batchId, title: this.props.title, description: this.props.description, category: this.props.category,
      priority: this.props.priority, assignee: this.props.assigneeId ? { id: this.props.assigneeId, name: this.props.assigneeName } : null, dueAt: new Date(next), recurrence: this.props.recurrence,
      createdBy: this.props.createdBy, now: i.now,
    }).withSeries(this.props.seriesId ?? this.id);
  }

  cancel(by: string, now: Date): void {
    this.assertOpen();
    this.props.status = 'CANCELLED'; this.props.updatedAt = now;
    this.facts.push({ type: TaskEvents.Cancelled, payload: this.eventPayload(), actorId: by });
  }
  markDeleted(by: string): void { this.facts.push({ type: TaskEvents.Deleted, payload: this.eventPayload(), actorId: by }); }

  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }

  private withSeries(id: string): Task { this.props.seriesId = id; return this; }
  private assertOpen(): void { if (this.props.status !== 'TODO') throw new TaskNotOpenError(); }
  private eventPayload(): Record<string, unknown> {
    const p = this.props;
    return { taskId: p.id, farmId: p.farmId, ownerId: p.ownerId, batchId: p.batchId, title: p.title, category: p.category, priority: p.priority, assigneeId: p.assigneeId, dueAt: p.dueAt.toISOString() };
  }
  private static title(t: string): string { const v = t.trim(); if (v.length < 2 || v.length > 120) throw new ValidationError('Le titre doit avoir de 2 à 120 caractères'); return v; }
  private static description(d?: string | null): string | null { const v = d?.trim(); if (v && v.length > 1000) throw new ValidationError('La description est limitée à 1000 caractères'); return v || null; }
  private static date(d: Date): Date { if (Number.isNaN(d.getTime())) throw new ValidationError('Date d\u2019échéance invalide'); return d; }
}

export const TASK_CATEGORIES: readonly string[] = Object.values(TaskCategory);
export const TASK_PRIORITIES: readonly string[] = Object.values(TaskPriority);
export const TASK_RECURRENCES: readonly string[] = Object.values(TaskRecurrence);
