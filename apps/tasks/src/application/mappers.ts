import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { Task } from '../domain/task.entity';
import { TaskView } from './views';

@Injectable()
export class TaskMapper {
  constructor(private readonly clock: Clock) {}
  view(t: Task): TaskView {
    const s = t.snapshot;
    return {
      id: s.id, farmId: s.farmId, batchId: s.batchId, title: s.title, description: s.description, category: s.category, priority: s.priority, status: s.status,
      assignee: s.assigneeId ? { id: s.assigneeId, name: s.assigneeName } : null, dueAt: s.dueAt.toISOString(), overdue: t.isOverdue(this.clock.now()), recurrence: s.recurrence, seriesId: s.seriesId,
      createdBy: s.createdBy, createdAt: s.createdAt.toISOString(), completedAt: s.completedAt?.toISOString() ?? null, completedBy: s.completedBy, completionNote: s.completionNote,
      proofRequired: s.proofRequired, proof: s.proof, reviewComment: s.reviewComment, postponeReason: s.postponeReason, requestedDueAt: s.requestedDueAt?.toISOString() ?? null,
    };
  }
}
