import type { TaskCategory, TaskPriority, TaskRecurrence, TaskStatus } from '@elevage/contracts';

export interface TaskView {
  id: string; farmId: string; batchId: string | null; title: string; description: string | null; category: TaskCategory; priority: TaskPriority; status: TaskStatus;
  assignee: { id: string; name: string | null } | null; dueAt: string; overdue: boolean; recurrence: TaskRecurrence; seriesId: string | null;
  createdBy: string; createdAt: string; completedAt: string | null; completedBy: string | null; completionNote: string | null;
}
export interface TaskSummaryView { todo: number; overdue: number; dueToday: number; doneLast7Days: number }
