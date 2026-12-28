import { TaskCategory, TaskEvents, TaskPriority, TaskProof, TaskRecurrence, TaskStatus } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import { TaskNotOpenError, TaskNotPendingError, TaskProofRequiredError } from './errors';
import type { DomainFact } from './domain-fact';

export interface Assignee { id: string; name: string | null }
export interface TaskProps {
  id: string; farmId: string; ownerId: string; batchId: string | null; title: string; description: string | null; category: TaskCategory; priority: TaskPriority; status: TaskStatus;
  assigneeId: string | null; assigneeName: string | null; dueAt: Date; recurrence: TaskRecurrence; seriesId: string | null; createdBy: string;
  createdAt: Date; updatedAt: Date; completedAt: Date | null; completedBy: string | null; completionNote: string | null;
  proofRequired: boolean; proof: TaskProof | null; reviewComment: string | null; reviewedBy: string | null; requestedDueAt: Date | null; postponeReason: string | null;
}
export interface NewTask {
  id: string; farmId: string; ownerId: string; batchId?: string | null; title: string; description?: string | null; category: TaskCategory; priority?: TaskPriority;
  assignee?: Assignee | null; dueAt: Date; recurrence?: TaskRecurrence; proofRequired?: boolean; createdBy: string; now: Date;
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
      proofRequired: i.proofRequired ?? false, proof: null, reviewComment: null, reviewedBy: null, requestedDueAt: null, postponeReason: null,
    });
    t.facts.push({ type: TaskEvents.Created, payload: t.eventPayload(), actorId: i.createdBy });
    if (t.props.assigneeId) t.facts.push({ type: TaskEvents.Assigned, payload: t.eventPayload(), actorId: i.createdBy });
    return t;
  }

  get id() { return this.props.id; }
  get farmId() { return this.props.farmId; }
  get snapshot(): Readonly<TaskProps> { return this.props; }
  isOpen(): boolean { return this.props.status === 'TODO' || this.props.status === 'REJECTED'; }
  isOverdue(now: Date): boolean { return this.isOpen() && this.props.dueAt.getTime() < now.getTime(); }
  isAssignedTo(userId: string): boolean { return this.props.assigneeId === userId; }

  update(c: { title?: string; description?: string | null; category?: TaskCategory; priority?: TaskPriority; dueAt?: Date; recurrence?: TaskRecurrence; batchId?: string | null; assignee?: Assignee | null; proofRequired?: boolean }, by: string, now: Date): void {
    this.assertOpen();
    if (c.title !== undefined) this.props.title = Task.title(c.title);
    if (c.description !== undefined) this.props.description = Task.description(c.description);
    if (c.category) this.props.category = c.category;
    if (c.priority) this.props.priority = c.priority;
    if (c.dueAt) this.props.dueAt = Task.date(c.dueAt);
    if (c.recurrence) { this.props.recurrence = c.recurrence; this.props.seriesId = c.recurrence === 'NONE' ? null : (this.props.seriesId ?? this.id); }
    if (c.batchId !== undefined) this.props.batchId = c.batchId;
    if (c.proofRequired !== undefined) this.props.proofRequired = c.proofRequired;
    const reassigned = c.assignee !== undefined && (c.assignee?.id ?? null) !== this.props.assigneeId;
    if (c.assignee !== undefined) { this.props.assigneeId = c.assignee?.id ?? null; this.props.assigneeName = c.assignee?.name ?? null; }
    this.props.updatedAt = now;
    this.facts.push({ type: TaskEvents.Updated, payload: this.eventPayload(), actorId: by });
    if (reassigned && this.props.assigneeId) this.facts.push({ type: TaskEvents.Assigned, payload: this.eventPayload(), actorId: by });
  }

  /**
   * L'agent « fait » la tâche. Si une preuve est demandée, la tâche part en validation (SUBMITTED) ;
   * sinon, et toujours pour un responsable, elle est terminée. Une tâche répétée renvoie alors sa prochaine occurrence.
   */
  complete(i: { by: string; byManager: boolean; managerIds?: string[]; note?: string | null; proof?: TaskProof | null; now: Date; nextId: string }): Task | null {
    this.assertOpen();
    const proof = Task.proof(i.proof, i.note);
    if (!i.byManager && this.props.proofRequired) {
      if (!proof) throw new TaskProofRequiredError();
      this.props.status = 'SUBMITTED'; this.props.proof = proof; this.props.reviewComment = null; this.props.completedBy = i.by; this.props.completionNote = proof.note ?? null; this.props.updatedAt = i.now;
      this.facts.push({ type: TaskEvents.Submitted, payload: { ...this.eventPayload(), managerIds: i.managerIds ?? [this.props.ownerId] }, actorId: i.by });
      return null;
    }
    if (proof) this.props.proof = proof;
    return this.finish(i.by, proof?.note ?? null, i.now, i.nextId);
  }

  /** Le responsable valide (DONE, prochaine occurrence si répétée) ou refuse (REJECTED, avec un motif) une tâche envoyée. */
  reviewSubmission(i: { by: string; approve: boolean; comment?: string | null; now: Date; nextId: string }): Task | null {
    if (this.props.status !== 'SUBMITTED') throw new TaskNotPendingError();
    const comment = i.comment?.trim().slice(0, 500) || null;
    this.props.reviewedBy = i.by; this.props.reviewComment = comment;
    if (i.approve) return this.finish(this.props.completedBy ?? i.by, this.props.completionNote, i.now, i.nextId, i.by);
    if (!comment) throw new ValidationError('Indiquez ce qu\u2019il faut refaire');
    this.props.status = 'REJECTED'; this.props.updatedAt = i.now;
    this.facts.push({ type: TaskEvents.Rejected, payload: { ...this.eventPayload(), comment }, actorId: i.by });
    return null;
  }

  /** L'agent demande de décaler l'échéance ; le responsable décidera. */
  requestPostpone(i: { by: string; managerIds?: string[]; reason: string; newDueAt: Date; now: Date }): void {
    this.assertOpen();
    const reason = i.reason.trim();
    if (reason.length < 2 || reason.length > 300) throw new ValidationError('Le motif doit avoir de 2 à 300 caractères');
    this.props.status = 'POSTPONE_REQUESTED'; this.props.postponeReason = reason; this.props.requestedDueAt = Task.date(i.newDueAt); this.props.reviewComment = null; this.props.updatedAt = i.now;
    this.facts.push({ type: TaskEvents.PostponeRequested, payload: { ...this.eventPayload(), managerIds: i.managerIds ?? [this.props.ownerId], reason, requestedDueAt: i.newDueAt.toISOString() }, actorId: i.by });
  }

  /** Accepter le report change l'échéance ; refuser remet la tâche à faire à son heure d'origine. */
  decidePostpone(i: { by: string; approve: boolean; comment?: string | null; now: Date }): void {
    if (this.props.status !== 'POSTPONE_REQUESTED') throw new TaskNotPendingError();
    if (i.approve && this.props.requestedDueAt) this.props.dueAt = this.props.requestedDueAt;
    this.props.status = 'TODO'; this.props.requestedDueAt = null; this.props.postponeReason = null; this.props.reviewedBy = i.by; this.props.reviewComment = i.comment?.trim().slice(0, 500) || null; this.props.updatedAt = i.now;
    this.facts.push({ type: TaskEvents.PostponeDecided, payload: { ...this.eventPayload(), approved: i.approve }, actorId: i.by });
  }

  private finish(doneBy: string, note: string | null, now: Date, nextId: string, reviewer?: string): Task | null {
    this.props.status = 'DONE'; this.props.completedAt = now; this.props.completedBy = doneBy; this.props.completionNote = note; this.props.updatedAt = now;
    this.facts.push({ type: TaskEvents.Completed, payload: { ...this.eventPayload(), completedBy: doneBy, validatedBy: reviewer ?? null, onTime: now.getTime() <= this.props.dueAt.getTime() }, actorId: reviewer ?? doneBy });
    if (this.props.recurrence === 'NONE') return null;
    const step = (this.props.recurrence === 'DAILY' ? 1 : 7) * DAY;
    let next = this.props.dueAt.getTime() + step;
    while (next <= now.getTime()) next += step;
    return Task.create({
      id: nextId, farmId: this.props.farmId, ownerId: this.props.ownerId, batchId: this.props.batchId, title: this.props.title, description: this.props.description, category: this.props.category,
      priority: this.props.priority, assignee: this.props.assigneeId ? { id: this.props.assigneeId, name: this.props.assigneeName } : null, dueAt: new Date(next), recurrence: this.props.recurrence,
      proofRequired: this.props.proofRequired, createdBy: this.props.createdBy, now,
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
  private assertOpen(): void { if (!this.isOpen()) throw new TaskNotOpenError(); }
  private eventPayload(): Record<string, unknown> {
    const p = this.props;
    return { taskId: p.id, farmId: p.farmId, ownerId: p.ownerId, batchId: p.batchId, title: p.title, category: p.category, priority: p.priority, assigneeId: p.assigneeId, dueAt: p.dueAt.toISOString() };
  }
  private static proof(p?: TaskProof | null, note?: string | null): TaskProof | null {
    const out: TaskProof = {};
    const text = (p?.note ?? note)?.trim().slice(0, 500); if (text) out.note = text;
    if (p?.photo) { if (p.photo.length > 400_000) throw new ValidationError('La photo est trop lourde'); out.photo = p.photo; }
    for (const k of ['count', 'kg', 'totalKg', 'temp', 'ph', 'o2'] as const) { const v = p?.[k]; if (v !== undefined && v !== null) { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1_000_000) throw new ValidationError(`Mesure « ${k} » invalide`); out[k] = v; } }
    return Object.keys(out).length ? out : null;
  }
  private static title(t: string): string { const v = t.trim(); if (v.length < 2 || v.length > 120) throw new ValidationError('Le titre doit avoir de 2 à 120 caractères'); return v; }
  private static description(d?: string | null): string | null { const v = d?.trim(); if (v && v.length > 1000) throw new ValidationError('La description est limitée à 1000 caractères'); return v || null; }
  private static date(d: Date): Date { if (Number.isNaN(d.getTime())) throw new ValidationError('Date d\u2019échéance invalide'); return d; }
}

export const TASK_CATEGORIES: readonly string[] = Object.values(TaskCategory);
export const TASK_PRIORITIES: readonly string[] = Object.values(TaskPriority);
export const TASK_RECURRENCES: readonly string[] = Object.values(TaskRecurrence);
